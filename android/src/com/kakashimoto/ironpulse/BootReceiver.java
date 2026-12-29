package com.kakashimoto.ironpulse;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

public class BootReceiver extends BroadcastReceiver {
    public static final String PREFS_NAME = "ironpulse_rest_prefs";
    public static final String KEY_END_AT = "rest_end_at";
    public static final String KEY_TITLE = "rest_title";
    public static final String KEY_BODY = "rest_body";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(action)
                && !Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            return;
        }
        try {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            long endAt = prefs.getLong(KEY_END_AT, 0L);
            long now = System.currentTimeMillis();
            if (endAt <= now + 500L) {
                prefs.edit().remove(KEY_END_AT).remove(KEY_TITLE).remove(KEY_BODY).apply();
                return;
            }
            String title = prefs.getString(KEY_TITLE, "Rest complete");
            String body = prefs.getString(KEY_BODY, "Time for your next set.");
            AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;

            Intent alarmIntent = new Intent(context, RestTimerReceiver.class);
            alarmIntent.putExtra("title", title);
            alarmIntent.putExtra("body", body);
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    ? PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
                    : PendingIntent.FLAG_UPDATE_CURRENT;
            PendingIntent pi = PendingIntent.getBroadcast(context, RestTimerReceiver.NOTIF_ID, alarmIntent, flags);

            boolean exactAllowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
            try {
                if (exactAllowed) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, pi);
                    } else {
                        am.setExact(AlarmManager.RTC_WAKEUP, endAt, pi);
                    }
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, pi);
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, endAt, pi);
                }
            } catch (SecurityException se) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endAt, pi);
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, endAt, pi);
                }
            }
        } catch (Exception ignored) {}
    }
}
