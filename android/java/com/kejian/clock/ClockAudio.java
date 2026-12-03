package com.kejian.clock;

import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.SoundPool;
import java.io.IOException;

final class ClockAudio {
    private static final AudioAttributes MEDIA = new AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
        .build();
    private final AssetManager assets;
    private final Channel ambient = new Channel();
    private final Channel cue = new Channel();
    private final SoundPool ticks = new SoundPool.Builder().setMaxStreams(1).setAudioAttributes(MEDIA).build();
    private int tickSample;
    private int tickStream;
    private boolean tickReady;

    ClockAudio(AssetManager assets) {
        this.assets = assets;
        ticks.setOnLoadCompleteListener((pool, id, status) -> {
            if (id == tickSample) tickReady = status == 0;
        });
        try (AssetFileDescriptor clip = assets.openFd("media/flip_recorded.wav")) {
            tickSample = ticks.load(clip, 1);
        } catch (IOException | RuntimeException ignored) {
            // The WebView can load the same sample if native playback is unavailable.
        }
    }

    void playAmbient(String clip, float volume, Runnable onError) {
        switch (clip) {
            case "ref_rain_loop":
            case "ref_forest_loop":
            case "ref_ocean_loop":
            case "ref_mojito_loop":
            case "stream_brook":
            case "noise_white":
            case "noise_pink":
            case "noise_brown":
                ambient.play("media/" + clip + ".ogg", volume, true, onError);
                break;
            default:
                onError.run();
        }
    }

    void playCue(String clip, float volume, Runnable onError) {
        switch (clip) {
            case "flip":
                if (tickReady) tickStream = ticks.play(tickSample, volume, volume, 1, 0, 1f);
                if (!tickReady || tickStream == 0) onError.run();
                break;
            case "chime":
            case "finish_single":
            case "finish_double":
                cue.play("cues/" + clip + ".wav", volume, false, onError);
                break;
            default:
                onError.run();
        }
    }

    void setAmbientVolume(float volume) {
        ambient.volume = volume;
        if (ambient.prepared) ambient.player.setVolume(volume, volume);
    }

    void stopAmbient() { ambient.release(); }

    void stopPlayback() {
        ambient.release();
        cue.release();
        if (tickStream != 0) ticks.stop(tickStream);
        tickStream = 0;
    }

    void release() {
        stopPlayback();
        ticks.release();
    }

    private final class Channel {
        private MediaPlayer player;
        private boolean prepared;
        private float volume;

        private void play(String file, float nextVolume, boolean loop, Runnable onError) {
            release();
            volume = nextVolume;
            MediaPlayer next = new MediaPlayer();
            player = next;
            try (AssetFileDescriptor asset = assets.openFd(file)) {
                next.setAudioAttributes(MEDIA);
                next.setDataSource(asset.getFileDescriptor(), asset.getStartOffset(), asset.getLength());
                next.setOnPreparedListener(result -> {
                    if (player != result) return;
                    try {
                        prepared = true;
                        result.setLooping(loop);
                        result.setVolume(volume, volume);
                        result.start();
                    } catch (IllegalStateException error) {
                        fail(result, onError);
                    }
                });
                next.setOnCompletionListener(result -> {
                    if (player == result) release();
                });
                next.setOnErrorListener((result, what, extra) -> {
                    fail(result, onError);
                    return true;
                });
                next.prepareAsync();
            } catch (IOException | RuntimeException error) {
                fail(next, onError);
            }
        }

        private void fail(MediaPlayer result, Runnable onError) {
            if (player != result) return;
            release();
            onError.run();
        }

        private void release() {
            if (player != null) player.release();
            player = null;
            prepared = false;
        }
    }
}
