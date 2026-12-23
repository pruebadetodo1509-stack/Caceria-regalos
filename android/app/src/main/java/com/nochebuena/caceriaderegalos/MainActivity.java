package com.nochebuena.caceriaderegalos;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    public static final String ALARM_CHANNEL_ID = "caceria_victory_alarm";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(VictoryAlarmPlugin.class);
        super.onCreate(savedInstanceState);
        createVictoryAlarmChannel();
    }

    private void createVictoryAlarmChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager == null) return;

            NotificationChannel channel = new NotificationChannel(
                ALARM_CHANNEL_ID,
                "Alarma de victoria",
                NotificationManager.IMPORTANCE_HIGH
            );
            channel.setDescription("Avisos sonoros cuando un jugador encuentra los 6 regalos.");
            channel.enableVibration(true);
            channel.enableLights(true);
            channel.setLightColor(0xFFE5A826);
            channel.setLockscreenVisibility(android.app.Notification.VISIBILITY_PUBLIC);

            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            channel.setSound(
                android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_ALARM),
                attrs
            );

            manager.createNotificationChannel(channel);
        }
    }
}
