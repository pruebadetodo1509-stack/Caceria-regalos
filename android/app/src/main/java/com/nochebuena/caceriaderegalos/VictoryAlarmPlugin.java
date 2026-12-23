package com.nochebuena.caceriaderegalos;

import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "VictoryAlarm")
public class VictoryAlarmPlugin extends Plugin {
    private MediaPlayer mediaPlayer;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private boolean active = false;

    @PluginMethod
    public void startAlarm(PluginCall call) {
        Context ctx = getContext();
        if (ctx == null) {
            call.reject("Contexto Android no disponible");
            return;
        }

        JSObject status = inspectAudioState(ctx);
        boolean dndBlocked = status.getBool("dndBlocked", false);
        int volumePct = status.getInteger("alarmVolumePct", 100);
        boolean mutedWarning = dndBlocked || volumePct < 20;

        stopInternal();
        active = true;

        // Acquire short wake lock so alarm stays audible while screen is off
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "CaceriaRegalos:VictoryAlarmLock"
                );
                wakeLock.acquire(120_000L);
            }
        } catch (Exception ignored) {
            // WakeLock failure must not block the alarm.
        }

        // Play alarm stream (USAGE_ALARM respects user's alarm volume and DND policy)
        try {
            Uri alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (alarmUri == null) {
                alarmUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            }
            mediaPlayer = new MediaPlayer();
            mediaPlayer.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            );
            mediaPlayer.setDataSource(ctx, alarmUri);
            mediaPlayer.setLooping(true);
            mediaPlayer.prepare();
            mediaPlayer.start();
        } catch (Exception ignored) {
            // WebView siren acts as fallback if native alarm tone cannot start.
        }

        // Start repeating vibration pattern
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vibrator = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                vibrator = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            }
            long[] pattern = new long[]{0, 480, 140, 480, 140, 800};
            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
                } else {
                    vibrator.vibrate(pattern, 0);
                }
            }
        } catch (Exception ignored) {
            // Ignore devices without vibration motor.
        }

        JSObject ret = new JSObject();
        ret.put("started", true);
        ret.put("mutedWarning", mutedWarning);
        call.resolve(ret);
    }

    @PluginMethod
    public void stopAlarm(PluginCall call) {
        stopInternal();
        call.resolve();
    }

    @PluginMethod
    public void getAlarmStatus(PluginCall call) {
        Context ctx = getContext();
        JSObject ret = ctx != null ? inspectAudioState(ctx) : new JSObject();
        ret.put("active", active);
        call.resolve(ret);
    }

    private JSObject inspectAudioState(Context ctx) {
        boolean dndBlocked = false;
        int alarmVolumePct = 100;
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                int filter = nm.getCurrentInterruptionFilter();
                dndBlocked = filter == NotificationManager.INTERRUPTION_FILTER_NONE;
            }
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                int current = am.getStreamVolume(AudioManager.STREAM_ALARM);
                int max = Math.max(1, am.getStreamMaxVolume(AudioManager.STREAM_ALARM));
                alarmVolumePct = Math.round((current * 100f) / max);
            }
        } catch (Exception ignored) {
            // Leave safe defaults.
        }
        JSObject res = new JSObject();
        res.put("dndBlocked", dndBlocked);
        res.put("alarmVolumePct", alarmVolumePct);
        return res;
    }

    private void stopInternal() {
        active = false;
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
            } catch (Exception ignored) {
            }
            try {
                mediaPlayer.release();
            } catch (Exception ignored) {
            }
            mediaPlayer = null;
        }
        if (vibrator != null) {
            try {
                vibrator.cancel();
            } catch (Exception ignored) {
            }
            vibrator = null;
        }
        if (wakeLock != null) {
            try {
                if (wakeLock.isHeld()) wakeLock.release();
            } catch (Exception ignored) {
            }
            wakeLock = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        stopInternal();
        super.handleOnDestroy();
    }
}
