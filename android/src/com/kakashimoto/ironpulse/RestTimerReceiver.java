package com.kakashimoto.ironpulse;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;

public class RestTimerReceiver extends BroadcastReceiver {
    public static final String CHANNEL_ID = "ironpulse_rest";
    public static final int NOTIF_ID = 4201;

    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            SharedPreferences prefs = context.getSharedPreferences(BootReceiver.PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().remove(BootReceiver.KEY_END_AT).remove(BootReceiver.KEY_TITLE).remove(BootReceiver.KEY_BODY).apply();

            String title = intent != null ? intent.getStringExtra("title") : null;
            String body = intent != null ? intent.getStringExtra("body") : null;
            if (title == null || title.isEmpty()) title = "Rest complete";
            if (body == null || body.isEmpty()) body = "Time for your next set.";

            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Rest Timer Alerts", NotificationManager.IMPORTANCE_HIGH);
                    ch.enableVibration(true);
                    ch.setVibrationPattern(new long[]{0, 120, 80, 120});
                    nm.createNotificationChannel(ch);
                }
                Intent open = new Intent(context, MainActivity.class);
                open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                        ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                        : PendingIntent.FLAG_UPDATE_CURRENT;
                PendingIntent pi = PendingIntent.getActivity(context, NOTIF_ID, open, flags);

                Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? new Notification.Builder(context, CHANNEL_ID)
                        : new Notification.Builder(context);
                b.setSmallIcon(R.drawable.ic_mark)
                        .setContentTitle(title)
                        .setContentText(body)
                        .setAutoCancel(true)
                        .setContentIntent(pi)
                        .setCategory(Notification.CATEGORY_ALARM)
                        .setVisibility(Notification.VISIBILITY_PUBLIC);
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                    b.setPriority(Notification.PRIORITY_HIGH);
                }
                nm.notify(NOTIF_ID, b.build());
            }

            Vibrator v = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
            if (v != null && v.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    v.vibrate(VibrationEffect.createWaveform(new long[]{0, 120, 80, 120}, -1));
                } else {
                    v.vibrate(new long[]{0, 120, 80, 120}, -1);
                }
            }
        } catch (Exception ignored) {}
    }
}
