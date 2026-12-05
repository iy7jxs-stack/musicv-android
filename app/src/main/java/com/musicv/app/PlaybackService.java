package com.musicv.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.Icon;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.SystemClock;

/** El reproductor en las notificaciones y la pantalla bloqueada. */
public class PlaybackService extends Service {
    private static final String CHANNEL = "playback";
    private static PlaybackService instance;

    private MediaSession session;
    private long artId;
    private Bitmap art;

    /** El motor avisa aquí de cada cambio. */
    static void sync(Context context) {
        if (instance != null) {
            instance.refresh();
        } else if (Engine.get(context).playing()) {
            try {
                context.startForegroundService(new Intent(context, PlaybackService.class));
            } catch (RuntimeException ignored) {
                // Android no permite iniciarlo desde segundo plano; se intentará en el siguiente cambio
            }
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        getSystemService(NotificationManager.class).createNotificationChannel(
                new NotificationChannel(CHANNEL, "Reproducción", NotificationManager.IMPORTANCE_LOW));
        Engine engine = Engine.get(this);
        session = new MediaSession(this, "MusicV");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { engine.play(); }
            @Override public void onPause() { engine.pause(); }
            @Override public void onStop() { engine.pause(); }
            @Override public void onSkipToNext() { engine.next(); }
            @Override public void onSkipToPrevious() { engine.previous(); }
            @Override public void onSeekTo(long ms) { engine.seek(ms); }
        });
        session.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String command = intent == null ? null : intent.getAction();
        Engine engine = Engine.get(this);
        if ("prev".equals(command)) engine.previous();
        if ("toggle".equals(command)) engine.toggle();
        if ("next".equals(command)) engine.next();
        refresh();
        return START_NOT_STICKY;
    }

    private void refresh() {
        Engine engine = Engine.get(this);
        long id = engine.songId();
        Library.Song song = Library.song(id);
        String title = song == null ? "MusicV" : song.title;
        String artist = song == null ? "" : song.artist;
        if (id != artId) {
            artId = id;
            byte[] data = song == null ? null : Library.art(this, id);
            art = data == null ? null : BitmapFactory.decodeByteArray(data, 0, data.length);
        }
        boolean playing = engine.playing();
        MediaMetadata.Builder meta = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, engine.duration());
        if (art != null) meta.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
        session.setMetadata(meta.build());
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS
                        | PlaybackState.ACTION_SEEK_TO | PlaybackState.ACTION_STOP)
                .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                        engine.position(), playing ? 1f : 0f, SystemClock.elapsedRealtime())
                .build());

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
        return new Notification.Action.Builder(Icon.createWithResource(this, icon), label, press).build();
    }

    /** Si se cierra la app mientras suena, la música continúa; en pausa, se retira la notificación. */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (!Engine.get(this).playing()) stopSelf();
    }

    @Override
    public void onDestroy() {
        instance = null;
        session.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
