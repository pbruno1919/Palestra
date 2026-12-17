package it.pbruno.palestra;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Notifica fissa durante la seduta: esercizio e carico, con un cronometro di sistema che conta
 * il recupero alla rovescia (o il tempo di seduta quando non sei in recupero). Il cronometro lo
 * aggiorna Android da solo, quindi funziona anche a schermo spento. Canale silenzioso: il suono
 * di fine recupero resta sul canale "recupero".
 */
@CapacitorPlugin(name = "SessionNotif")
public class SessionNotifPlugin extends Plugin {
    private static final String CHANNEL = "seduta";
    private static final int ID = 7101;

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "Seduta in corso", NotificationManager.IMPORTANCE_LOW);
                ch.setDescription("Esercizio, carico e cronometro durante l'allenamento");
                ch.setShowBadge(false);
                ch.setSound(null, null);
                ch.enableVibration(false);
                nm.createNotificationChannel(ch);
            }
        }
    }

    @PluginMethod
    public void show(PluginCall call) {
        try {
            ensureChannel();
            Context ctx = getContext();
            Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
            if (open != null) open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            PendingIntent pi = open == null ? null : PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            int icon = ctx.getResources().getIdentifier("ic_stat_palestra", "drawable", ctx.getPackageName());
            if (icon == 0) icon = ctx.getApplicationInfo().icon;
            long base = (long) call.getDouble("base", (double) System.currentTimeMillis()).doubleValue();
            boolean down = Boolean.TRUE.equals(call.getBoolean("down", false));
            NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
                .setSmallIcon(icon)
                .setColor(0xFFFF6A00)
                .setContentTitle(call.getString("title", "Seduta in corso"))
                .setContentText(call.getString("text", ""))
                .setSubText(call.getString("sub", null))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setSilent(true)
                .setShowWhen(true)
                .setWhen(base)
                .setUsesChronometer(true)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setPriority(NotificationCompat.PRIORITY_LOW);
            if (Build.VERSION.SDK_INT >= 24) b.setChronometerCountDown(down);
            if (pi != null) b.setContentIntent(pi);
            NotificationManagerCompat.from(ctx).notify(ID, b.build());
            call.resolve();
        } catch (SecurityException e) {
            call.reject("Notifiche non permesse", e);
        } catch (Exception e) {
            call.reject("Notifica non mostrata", e);
        }
    }

    @PluginMethod
    public void clear(PluginCall call) {
        try { NotificationManagerCompat.from(getContext()).cancel(ID); } catch (Exception e) {}
        call.resolve();
    }
}
