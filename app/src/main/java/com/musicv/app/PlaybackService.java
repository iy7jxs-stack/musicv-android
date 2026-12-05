package com.musicv.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;

/**
 * Reproducción en segundo plano: sesión multimedia, notificación con controles y
 * procesador despierto mientras suena. Todo se usa desde el hilo principal.
 */
public class PlaybackService extends Service {
    private static final String CHANNEL = "playback";
    private static PlaybackService instance;
    private static String title = "MusicV";
    private static String artist = "";
    private static boolean playing;
    private static long position;
    private static long duration;
    private static long updatedAt;
    private static Bitmap art;

    private MediaSession session;
    private PowerManager.WakeLock wakeLock;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final Runnable sleep = () -> {
        if (wakeLock.isHeld()) wakeLock.release();
    };
    private Object modeListener;

    /** Auriculares desconectados: se pausa para no sonar por el altavoz. */
    private final BroadcastReceiver noisy = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            MainActivity.control("pause", 0);
        }
    };

    static void update(Context context, String newTitle, String newArtist, boolean isPlaying, long pos, long dur) {
        if (!newTitle.equals(title)) art = null;
        android.util.Log.i("MusicV", "estado " + (isPlaying ? "sonando " : "pausa ") + pos + " " + newTitle);
        title = newTitle;
        artist = newArtist;
        playing = isPlaying;
        position = pos;
        duration = dur;
        updatedAt = SystemClock.elapsedRealtime();
        if (instance != null) {
            instance.refresh();
        } else if (isPlaying) {
            try {
                context.startForegroundService(new Intent(context, PlaybackService.class));
            } catch (RuntimeException ignored) {
                // Android no permite iniciarlo desde segundo plano; se intentará en el siguiente cambio
            }
        }
    }

    static void artwork(Bitmap bitmap) {
        art = bitmap;
        if (instance != null) instance.refresh();
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        getSystemService(NotificationManager.class).createNotificationChannel(
                new NotificationChannel(CHANNEL, "Reproducción", NotificationManager.IMPORTANCE_LOW));
        wakeLock = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MusicV:playback");
        wakeLock.setReferenceCounted(false);

        session = new MediaSession(this, "MusicV");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { MainActivity.control("play", 0); }
            @Override public void onPause() { MainActivity.control("pause", 0); }
            @Override public void onStop() { MainActivity.control("pause", 0); }
            @Override public void onSkipToNext() { MainActivity.control("next", 0); }
            @Override public void onSkipToPrevious() { MainActivity.control("prev", 0); }
            @Override public void onSeekTo(long ms) { MainActivity.control("seek", ms / 1000.0); }
        });
        session.setActive(true);

        IntentFilter filter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(noisy, filter, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(noisy, filter);

        if (Build.VERSION.SDK_INT >= 31) {
            // Llamadas: se pausa al sonar o contestar, sin pedir permisos del teléfono
            AudioManager.OnModeChangedListener listener = mode -> {
                if (mode != AudioManager.MODE_NORMAL) MainActivity.control("pause", 0);
            };
            getSystemService(AudioManager.class).addOnModeChangedListener(getMainExecutor(), listener);
            modeListener = listener;
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String command = intent == null ? null : intent.getAction();
        if (command != null) MainActivity.control(command, 0);
        refresh();
        return START_NOT_STICKY;
    }

    private void refresh() {
        MediaMetadata.Builder data = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, duration);
        if (art != null) data.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
        session.setMetadata(data.build());
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                        | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_STOP)
                .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                        position, playing ? 1f : 0f, updatedAt)
                .build());

        handler.removeCallbacks(sleep);
        if (playing) wakeLock.acquire(3 * 60 * 60 * 1000L);
        else handler.postDelayed(sleep, 15000);

        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification notification = new Notification.Builder(this, CHANNEL)
                .setContentTitle(title)
                .setContentText(artist)
                .setLargeIcon(art)
                .setSmallIcon(R.drawable.ic_note)
                .setContentIntent(open)
                .setOngoing(playing)
                .setOnlyAlertOnce(true)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .addAction(button(android.R.drawable.ic_media_previous, "Anterior", "prev"))
                .addAction(button(playing ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                        playing ? "Pausar" : "Reproducir", "toggle"))
                .addAction(button(android.R.drawable.ic_media_next, "Siguiente", "next"))
                .setStyle(new Notification.MediaStyle()
                        .setMediaSession(session.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2))
                .build();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(1, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(1, notification);
        }
    }

    private Notification.Action button(int icon, String label, String command) {
        PendingIntent press = PendingIntent.getService(this, command.hashCode(),
                new Intent(this, PlaybackService.class).setAction(command), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this, icon), label, press).build();
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        instance = null;
        handler.removeCallbacks(sleep);
        if (wakeLock.isHeld()) wakeLock.release();
        unregisterReceiver(noisy);
        if (Build.VERSION.SDK_INT >= 31 && modeListener != null) {
            getSystemService(AudioManager.class).removeOnModeChangedListener((AudioManager.OnModeChangedListener) modeListener);
        }
        session.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
