package com.musicv.app;

import android.content.ContentUris;
import android.content.Context;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.provider.MediaStore;
import android.util.LruCache;
import android.util.Size;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/** La música que ya está en el teléfono, según el índice de Android (MediaStore). */
final class Library {
    static final class Song {
        long id;
        String title;
        String artist;
        String album;
        long duration;
    }

    private static final Map<Long, Song> SONGS = new ConcurrentHashMap<>();
    private static final LruCache<Long, byte[]> ART = new LruCache<Long, byte[]>(6 * 1024 * 1024) {
        @Override
        protected int sizeOf(Long key, byte[] value) {
            return value.length + 1;
        }
    };

    static Uri uri(long id) {
        return ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id);
    }

    static Song song(long id) {
        return SONGS.get(id);
    }

    /** Lee las canciones: deja fuera tonos, alarmas, notas de voz y clips de menos de 30 segundos. */
    static synchronized String scan(Context context) {
        JSONArray list = new JSONArray();
        String[] columns = {MediaStore.Audio.Media._ID, MediaStore.Audio.Media.TITLE, MediaStore.Audio.Media.ARTIST,
                MediaStore.Audio.Media.ALBUM, MediaStore.Audio.Media.DURATION, MediaStore.Audio.Media.DATA,
                android.os.Build.VERSION.SDK_INT >= 30 ? MediaStore.Audio.Media.GENRE : MediaStore.Audio.Media.ALBUM};
        String where = MediaStore.Audio.Media.DURATION + ">=30000 AND " + MediaStore.Audio.Media.IS_RINGTONE + "=0 AND "
                + MediaStore.Audio.Media.IS_NOTIFICATION + "=0 AND " + MediaStore.Audio.Media.IS_ALARM + "=0";
        try (Cursor c = context.getContentResolver().query(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, columns, where, null,
                MediaStore.Audio.Media.TITLE + " COLLATE NOCASE")) {
            SONGS.clear();
            while (c != null && c.moveToNext()) {
                String path = c.getString(5) == null ? "" : c.getString(5).toLowerCase(java.util.Locale.ROOT);
                if (path.contains("voice notes") || path.contains("/recordings/") || path.contains("call_rec")) continue;
                Song s = new Song();
                s.id = c.getLong(0);
                s.title = c.getString(1) == null ? "Sin título" : c.getString(1);
                s.artist = c.getString(2) == null || c.getString(2).startsWith("<") ? "Artista desconocido" : c.getString(2);
                s.album = c.getString(3) == null ? "Sin álbum" : c.getString(3);
                s.duration = c.getLong(4);
                String genre = android.os.Build.VERSION.SDK_INT >= 30 && c.getString(6) != null ? c.getString(6) : "";
                SONGS.put(s.id, s);
                list.put(new JSONObject().put("id", String.valueOf(s.id)).put("title", s.title).put("artist", s.artist)
                        .put("album", s.album).put("genre", genre).put("duration", s.duration / 1000.0));
            }
        } catch (SecurityException | JSONException e) {
            android.util.Log.w("MusicV", "no se pudo leer la biblioteca", e);
        }
        android.util.Log.i("MusicV", "biblioteca " + list.length());
        return list.toString();
    }

    /** Carátula en JPEG, o null si la canción no trae ninguna. */
    static byte[] art(Context context, long id) {
        byte[] cached = ART.get(id);
        if (cached != null) return cached.length == 0 ? null : cached;
        Bitmap bitmap = null;
        try {
            if (android.os.Build.VERSION.SDK_INT >= 29) {
                bitmap = context.getContentResolver().loadThumbnail(uri(id), new Size(512, 512), null);
            } else {
                MediaMetadataRetriever r = new MediaMetadataRetriever();
                r.setDataSource(context, uri(id));
                byte[] raw = r.getEmbeddedPicture();
                r.release();
                if (raw != null) bitmap = BitmapFactory.decodeByteArray(raw, 0, raw.length);
            }
        } catch (Exception ignored) {
            // La canción no tiene carátula
        }
        byte[] data = new byte[0];
        if (bitmap != null) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 85, out);
            data = out.toByteArray();
        }
        ART.put(id, data);
        return data.length == 0 ? null : data;
    }
}
