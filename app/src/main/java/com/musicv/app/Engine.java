package com.musicv.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.PlaybackParams;
import android.media.audiofx.Equalizer;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Random;
import java.util.Set;

/**
 * El reproductor. Es nativo y vive aparte de la pantalla: la música no depende de lo que
 * se esté dibujando y sigue con la app cerrada. Todo se llama desde el hilo principal.
 */
final class Engine {
    private static final int[] BANDS_HZ = {60, 230, 910, 3600, 14000};
    private static Engine instance;

    static Engine get(Context context) {
        if (instance == null) instance = new Engine(context.getApplicationContext());
        return instance;
    }

    /** Un plato: un MediaPlayer con su ecualizador. */
    private final class Deck {
        MediaPlayer player;
        Equalizer eq;
        long id;
        boolean ready;
        boolean wantPlay;
        float gain = 1f;
        float manual = 1f;
        float rate = 1f;
        float bass;
        int startMs;

        void load(long songId, int atMs, boolean autoplay) {
            release();
            id = songId;
            wantPlay = autoplay;
            startMs = atMs;
            player = new MediaPlayer();
            player.setAudioAttributes(attributes);
            player.setWakeMode(context, PowerManager.PARTIAL_WAKE_LOCK);
            player.setOnPreparedListener(p -> {
                ready = true;
                makeEq();
                volume();
                if (startMs > 0) seek(startMs);
                if (wantPlay) start();
                changed();
            });
            player.setOnCompletionListener(p -> ended(this));
            player.setOnSeekCompleteListener(p -> changed());
            player.setOnErrorListener((p, what, extra) -> {
                Log.w("MusicV", "error de audio " + what + " " + extra);
                ready = false;
                wantPlay = false;
                changed();
                return true;
            });
            try {
                player.setDataSource(context, Library.uri(songId));
                player.prepareAsync();
            } catch (Exception e) {
                Log.w("MusicV", "no se pudo abrir " + songId, e);
            }
        }

        void start() {
            wantPlay = true;
            if (!ready) return;
            player.start();
            if (rate != 1f) speed(rate);
        }

        void pause() {
            wantPlay = false;
            if (ready && player.isPlaying()) player.pause();
        }

        boolean playing() {
            return player != null && (ready ? player.isPlaying() : wantPlay);
        }

        int position() {
            return ready ? player.getCurrentPosition() : startMs;
        }

        int duration() {
            if (ready) return Math.max(0, player.getDuration());
            Library.Song s = Library.song(id);
            return s == null ? 0 : (int) s.duration;
        }

        void seek(int ms) {
            if (!ready) {
                startMs = ms;
                return;
            }
            player.seekTo(ms, MediaPlayer.SEEK_CLOSEST);
        }

        void speed(float value) {
            rate = value;
            if (!ready || !player.isPlaying()) return;
            try {
                player.setPlaybackParams(new PlaybackParams().setSpeed(value));
            } catch (RuntimeException ignored) {
                // Algunos teléfonos no permiten cambiar la velocidad
            }
        }

        void volume() {
            if (player == null) return;
            float v = muted ? 0f : master * gain * manual * duck;
            player.setVolume(v, v);
        }

        private void makeEq() {
            try {
                eq = new Equalizer(0, player.getAudioSessionId());
                eq.setEnabled(true);
                equalize();
            } catch (RuntimeException e) {
                eq = null;
            }
        }

        void equalize() {
            if (eq == null) return;
            short[] range = eq.getBandLevelRange();
            for (short band = 0; band < eq.getNumberOfBands(); band++) {
                int hz = eq.getCenterFreq(band) / 1000;
                int nearest = 0;
                for (int i = 1; i < BANDS_HZ.length; i++) {
                    if (Math.abs(Math.log((double) hz / BANDS_HZ[i])) < Math.abs(Math.log((double) hz / BANDS_HZ[nearest]))) nearest = i;
                }
                float db = bands[nearest] + (hz < 250 ? bass : 0);
                eq.setBandLevel(band, (short) Math.max(range[0], Math.min(range[1], db * 100)));
            }
        }

        void release() {
            if (eq != null) eq.release();
            eq = null;
            if (player != null) player.release();
            player = null;
            ready = false;
            wantPlay = false;
            gain = 1f;
            rate = 1f;
            bass = 0;
            id = 0;
        }
    }

    private final Context context;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final AudioAttributes attributes = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build();
    private final AudioManager audio;
    private final AudioFocusRequest focus;
    private boolean resumeOnFocus;
    private final Deck[] decks = {new Deck(), new Deck()};
    private int active;

    private final List<Long> queue = new ArrayList<>();
    private final List<Long> back = new ArrayList<>();
    private final Set<Long> played = new HashSet<>();
    private final Random random = new Random();
    private String repeat = "off";
    private String mode = "";
    private boolean shuffle;
    private int fadeSeconds = 6;
    private float master = 1f;
    private boolean muted;
    private float duck = 1f;
    private final float[] bands = new float[5];
    private float cross;

    private JSONObject plan;
    private Runnable mixing;
    private long sleepAt;

    private TextToSpeech voice;
    private boolean voiceReady;
    private String voiceStatus = "";

    /** Quien quiera enterarse de los cambios (la pantalla y el servicio). */
    Runnable onScreen;

    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent intent) {
            pause();
        }
    };

    private final Runnable watch = new Runnable() {
        @Override
        public void run() {
            handler.postDelayed(this, 200);
            if (sleepAt > 0 && System.currentTimeMillis() >= sleepAt) {
                sleepAt = 0;
                pause();
            }
            autoMix();
        }
    };

    private Engine(Context context) {
        this.context = context;
        audio = context.getSystemService(AudioManager.class);
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                .setAudioAttributes(attributes)
                .setOnAudioFocusChangeListener(this::focusChanged, handler)
                .build();
        IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(noisy, filter, Context.RECEIVER_NOT_EXPORTED);
        else context.registerReceiver(noisy, filter);
        handler.post(watch);
    }

    private void focusChanged(int change) {
        if (change == AudioManager.AUDIOFOCUS_LOSS) {
            pause();
        } else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            boolean was = playing();
            pause();
            resumeOnFocus = was;
        } else if (change == AudioManager.AUDIOFOCUS_GAIN && resumeOnFocus) {
            resumeOnFocus = false;
            play();
        }
    }

    // ---------- estado ----------
    private Deck current() {
        return decks[active];
    }

    private Deck other() {
        return decks[1 - active];
    }

    long songId() {
        return current().id;
    }

    boolean playing() {
        return current().playing() || (mode.equals("manual") && other().playing());
    }

    long position() {
        return current().position();
    }

    long duration() {
        return current().duration();
    }

    private void changed() {
        PlaybackService.sync(context);
        if (onScreen != null) onScreen.run();
    }

    String state() {
        try {
            JSONArray list = new JSONArray();
            for (Deck d : decks) {
                list.put(new JSONObject().put("id", String.valueOf(d.id)).put("playing", d.playing())
                        .put("time", d.position() / 1000.0).put("duration", d.duration() / 1000.0));
            }
            return new JSONObject().put("id", current().id == 0 ? "" : String.valueOf(current().id)).put("playing", playing())
                    .put("time", position() / 1000.0).put("duration", duration() / 1000.0).put("mixing", mixing != null)
                    .put("sleepAt", sleepAt).put("active", active).put("cross", cross).put("voice", voiceStatus)
                    .put("decks", list).toString();
        } catch (JSONException e) {
            return "{}";
        }
    }

    // ---------- órdenes ----------
    void command(JSONObject o) throws JSONException {
        switch (o.getString("c")) {
            case "queue": {
                JSONArray ids = o.getJSONArray("ids");
                queue.clear();
                for (int i = 0; i < ids.length(); i++) queue.add(Long.parseLong(ids.getString(i)));
                break;
            }
            case "load": load(Long.parseLong(o.getString("id")), o.optBoolean("play")); break;
            case "play": play(); break;
            case "pause": pause(); break;
            case "toggle": toggle(); break;
            case "next": next(); break;
            case "prev": previous(); break;
            case "seek": seek((long) (o.getDouble("s") * 1000)); break;
            case "options": options(o); break;
            case "plan": plan = o; break;
            case "mixNow": mixNow(); break;
            case "sleep": {
                int minutes = o.getInt("min");
                sleepAt = minutes <= 0 ? 0 : System.currentTimeMillis() + minutes * 60000L;
                changed();
                break;
            }
            case "say": say(o.getString("text")); break;
            case "deckLoad": decks[o.getInt("n")].load(Long.parseLong(o.getString("id")), 0, false); applyCross(); changed(); break;
            case "deckToggle": {
                Deck d = decks[o.getInt("n")];
                if (d.playing()) d.pause();
                else if (grabFocus()) d.start();
                changed();
                break;
            }
            case "deck": {
                Deck d = decks[o.getInt("n")];
                if (o.has("vol")) d.manual = (float) o.getDouble("vol");
                if (o.has("rate")) d.speed((float) o.getDouble("rate"));
                if (o.has("bass")) {
                    d.bass = (float) o.getDouble("bass");
                    d.equalize();
                }
                d.volume();
                break;
            }
            case "cross": cross = (float) o.getDouble("x"); applyCross(); changed(); break;
            default: Log.w("MusicV", "orden desconocida " + o);
        }
    }

    private void options(JSONObject o) {
        String before = mode;
        repeat = o.optString("repeat", repeat);
        shuffle = o.optBoolean("shuffle", shuffle);
        mode = o.optString("dj", mode);
        fadeSeconds = o.optInt("fade", fadeSeconds);
        master = (float) (o.optDouble("volume", master * 100) / 100);
        muted = o.optBoolean("muted", muted);
        JSONArray eq = o.optJSONArray("eq");
        if (eq != null) {
            for (int i = 0; i < bands.length; i++) bands[i] = (float) eq.optDouble(i);
        }
        if (o.optBoolean("voice") && voice == null) startVoice();
        if (!mode.equals(before)) {
            stopMix();
            plan = null;
            if (before.equals("manual")) {
                for (Deck d : decks) {
                    d.manual = 1f;
                    d.bass = 0;
                    d.speed(1f);
                    d.gain = 1f;
                }
                other().release();
            }
            if (mode.equals("manual")) {
                other().load(peekNext(), 0, false);
                cross = active;
                applyCross();
            }
        }
        for (Deck d : decks) {
            d.volume();
            d.equalize();
        }
    }

    private void applyCross() {
        if (!mode.equals("manual")) return;
        decks[0].gain = (float) Math.cos(cross * Math.PI / 2);
        decks[1].gain = (float) Math.sin(cross * Math.PI / 2);
        decks[0].volume();
        decks[1].volume();
        int dominant = cross < .5f ? 0 : 1;
        if (decks[dominant].id != 0) active = dominant;
    }

    private boolean grabFocus() {
        return audio.requestAudioFocus(focus) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    }

    void load(long id, boolean autoplay) {
        stopMix();
        if (current().id != 0 && current().id != id) back.add(current().id);
        other().release();
        current().load(id, 0, autoplay && grabFocus());
        played.add(id);
        plan = null;
        changed();
    }

    void play() {
        if (current().id == 0) {
            if (!queue.isEmpty()) load(queue.get(0), true);
            return;
        }
        resumeOnFocus = false;
        if (!grabFocus()) return;
        current().start();
        changed();
    }

    void pause() {
        resumeOnFocus = false;
        stopMix();
        for (Deck d : decks) d.pause();
        changed();
    }

    void toggle() {
        if (playing()) pause();
        else play();
    }

    void seek(long ms) {
        stopMix();
        current().seek((int) Math.max(0, ms));
    }

    private long peekNext() {
        if (queue.isEmpty()) return current().id;
        int i = queue.indexOf(current().id);
        if (shuffle) {
            List<Long> left = new ArrayList<>(queue);
            left.removeAll(played);
            if (left.isEmpty()) {
                played.clear();
                left.addAll(queue);
                left.remove(current().id);
            }
            return left.isEmpty() ? current().id : left.get(random.nextInt(left.size()));
        }
        return queue.get((i + 1) % queue.size());
    }

    /** La siguiente: la que eligió el DJ si hay plan; si no, la de la lista. */
    private long nextId() {
        if (plan != null && String.valueOf(current().id).equals(plan.optString("from"))) {
            long to = Long.parseLong(plan.optString("to", "0"));
            if (Library.song(to) != null) return to;
        }
        return peekNext();
    }

    private boolean atEndOfList() {
        return !shuffle && mode.isEmpty() && repeat.equals("off") && queue.indexOf(current().id) == queue.size() - 1;
    }

    void next() {
        if (current().id == 0) return;
        long id = nextId();
        if (!mode.isEmpty() && !mode.equals("manual") && current().playing()) mix(id, Math.min(4, fadeSeconds), 0, 1f, "");
        else load(id, true);
    }

    void previous() {
        if (current().id == 0) return;
        if (current().position() > 3000 || (back.isEmpty() && queue.indexOf(current().id) <= 0)) {
            seek(0);
            changed();
            return;
        }
        long id = !back.isEmpty() ? back.remove(back.size() - 1) : queue.get(queue.indexOf(current().id) - 1);
        stopMix();
        other().release();
        current().load(id, 0, grabFocus());
        plan = null;
        changed();
    }

    private void ended(Deck deck) {
        if (deck != current() || mixing != null || mode.equals("manual")) {
            changed();
            return;
        }
        if (repeat.equals("one") && mode.isEmpty()) {
            deck.seek(0);
            deck.start();
        } else if (atEndOfList()) {
            deck.pause();
            deck.seek(0);
        } else {
            load(nextId(), true);
            return;
        }
        changed();
    }

    // ---------- mezclas ----------
    private void autoMix() {
        Deck d = current();
        if (mixing != null || !d.ready || !d.player.isPlaying() || mode.isEmpty() || mode.equals("manual")) return;
        int left = d.duration() - d.position();
        boolean planned = mode.equals("ai") && plan != null && String.valueOf(d.id).equals(plan.optString("from"));
        if (planned && d.position() >= plan.optDouble("exitAt", 1e9) * 1000) {
            mix(nextId(), plan.optDouble("len", fadeSeconds), (int) (plan.optDouble("cue") * 1000),
                    (float) plan.optDouble("rate", 1), plan.optString("say"));
            return;
        }
        double length = mode.equals("continuous") ? 1 : Math.min(fadeSeconds, d.duration() / 3000.0);
        if (!planned && left <= length * 1000) mix(nextId(), Math.max(.5, left / 1000.0), 0, 1f, "");
    }

    private void mixNow() {
        if (current().id == 0) return;
        boolean planned = plan != null && String.valueOf(current().id).equals(plan.optString("from"));
        mix(nextId(), planned ? plan.optDouble("len", fadeSeconds) : fadeSeconds,
                planned ? (int) (plan.optDouble("cue") * 1000) : 0, planned ? (float) plan.optDouble("rate", 1) : 1f,
                planned ? plan.optString("say") : "");
    }

    /** Crossfade de potencia constante; a mitad de mezcla se cambian los graves de un plato al otro. */
    private void mix(long id, double seconds, int cueMs, float rate, String speech) {
        if (id == 0 || id == current().id || !grabFocus()) return;
        stopMix();
        final Deck from = current();
        final Deck to = other();
        to.load(id, cueMs, false);
        to.gain = 0f;
        to.rate = rate;
        to.wantPlay = true;
        active = 1 - active;
        back.add(from.id);
        played.add(id);
        plan = null;
        Log.i("MusicV", "mezcla " + from.id + " -> " + id + " " + seconds + "s");
        if (!speech.isEmpty()) say(speech);
        final long length = (long) (Math.max(.5, seconds) * 1000);
        mixing = new Runnable() {
            long start;

            @Override
            public void run() {
                // El reloj empieza cuando la canción entrante ya está lista
                if (!to.ready) {
                    handler.postDelayed(this, 40);
                    return;
                }
                if (start == 0) start = SystemClock.elapsedRealtime();
                float x = Math.min(1f, (SystemClock.elapsedRealtime() - start) / (float) length);
                from.gain = (float) Math.cos(x * Math.PI / 2);
                to.gain = (float) Math.sin(x * Math.PI / 2);
                from.volume();
                to.volume();
                float swap = Math.max(0f, Math.min(1f, (x - .35f) / .3f));
                if (Math.abs(from.bass + 12 * swap) > 2 || swap == 1f) {
                    from.bass = -12 * swap;
                    from.equalize();
                }
                if (x < 1f) {
                    handler.postDelayed(this, 40);
                    return;
                }
                mixing = null;
                from.release();
                restoreTempo(to);
                changed();
            }
        };
        handler.post(mixing);
        changed();
    }

    /** Devuelve el tempo a su valor normal en pocos pasos para que no se note. */
    private void restoreTempo(Deck deck) {
        if (Math.abs(deck.rate - 1f) < .005f) {
            if (deck.rate != 1f) deck.speed(1f);
            return;
        }
        long id = deck.id;
        handler.postDelayed(() -> {
            if (deck.id != id || !deck.playing()) return;
            deck.speed(deck.rate > 1f ? Math.max(1f, deck.rate - .01f) : Math.min(1f, deck.rate + .01f));
            restoreTempo(deck);
        }, 1500);
    }

    private void stopMix() {
        if (mixing == null) return;
        handler.removeCallbacks(mixing);
        mixing = null;
        other().release();
        current().gain = 1f;
        current().volume();
    }

    // ---------- la voz del DJ (motor de voz del propio teléfono) ----------
    private void startVoice() {
        voice = new TextToSpeech(context, status -> handler.post(() -> {
            int language = TextToSpeech.LANG_NOT_SUPPORTED;
            if (status == TextToSpeech.SUCCESS) {
                // Se prefiere el español caribeño; si el teléfono no lo trae, el que tenga
                for (String c : new String[]{"CU", "PR", "DO", "PE", "MX", "US", "ES", ""}) {
                    language = voice.setLanguage(c.isEmpty() ? new Locale("es") : new Locale("es", c));
                    if (language >= TextToSpeech.LANG_AVAILABLE) break;
                }
                voice.setPitch(1.12f);       // voz más viva y alegre
                voice.setSpeechRate(1.08f);  // ritmo de animador
            }
            voiceReady = language >= TextToSpeech.LANG_AVAILABLE;
            voiceStatus = voiceReady ? "lista" : "sin voz en español";
            Log.i("MusicV", "voz " + voiceStatus);
            if (voiceReady) {
                voice.setAudioAttributes(attributes);
                voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    @Override public void onStart(String id) { handler.post(() -> duck(.3f)); }
                    @Override public void onDone(String id) { handler.post(() -> duck(1f)); }
                    @Override @Deprecated public void onError(String id) { handler.post(() -> duck(1f)); }
                    @Override public void onStop(String id, boolean interrupted) { handler.post(() -> duck(1f)); }
                });
            }
            changed();
        }));
    }

    private void duck(float value) {
        duck = value;
        for (Deck d : decks) d.volume();
    }

    private void say(String text) {
        Log.i("MusicV", "dice " + text.length());
        if (voice == null) startVoice();
        if (voiceReady) voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, "dj");
        else handler.postDelayed(() -> {
            if (voiceReady) voice.speak(text, TextToSpeech.QUEUE_FLUSH, null, "dj");
        }, 1200);
    }
}
