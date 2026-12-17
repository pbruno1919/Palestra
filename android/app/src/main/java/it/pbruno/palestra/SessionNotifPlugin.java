package it.pbruno.palestra;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Notifica fissa durante la seduta, con layout personalizzato nei colori dell'app:
 * etichetta (RECUPERO / SEDUTA), cronometro grande gestito da Android (conto alla rovescia del recupero
 * oppure tempo di seduta, funziona anche a schermo spento), prossima serie e due pulsanti (+30″, Salta recupero).
 * I pulsanti aggiornano subito la notifica qui e avvisano l'app (evento "action") che sposta il recupero.
 * Canale silenzioso: il suono di fine recupero resta sul canale "recupero".
 */
@CapacitorPlugin(name = "SessionNotif")
public class SessionNotifPlugin extends Plugin {
    private static final String CHANNEL = "seduta";
    private static final int ID = 7101;
    private static final String ACTION = "it.pbruno.palestra.SESSION_ACTION";

    // ultimo stato mostrato, per poter reagire ai pulsanti anche se l'app è in secondo piano
    private String label = "SEDUTA", title = "", text = "", restText = "", setTitle = "", setText = "";
    private long base = 0, sessionStart = 0;
    private boolean down = false;
    // promemoria stretching (solo notifica aperta); stLabel vuoto = nascosto
    private String stLabel = "", stName = "", stSub = "", stImgB64 = "";
    private Bitmap stImg = null;
    private BroadcastReceiver receiver;

    @Override
    public void load() {
        receiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent i) {
                String a = i.getStringExtra("a");
                if (a == null) return;
                if ("add30".equals(a) && down) { base += 30000; post(); }
                else if ("skip".equals(a)) { showSet(); post(); }
                JSObject o = new JSObject();
                o.put("a", a);
                notifyListeners("action", o, true);
            }
        };
        ContextCompat.registerReceiver(getContext(), receiver, new IntentFilter(ACTION), ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    protected void handleOnDestroy() {
        try { getContext().unregisterReceiver(receiver); } catch (Exception e) {}
    }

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

    private void showSet() {
        stLabel = "";
        down = false; base = sessionStart; label = "SEDUTA"; title = setTitle; text = setText;
    }

    private PendingIntent action(String a, int req) {
        Intent i = new Intent(ACTION).setPackage(getContext().getPackageName()).putExtra("a", a);
        return PendingIntent.getBroadcast(getContext(), req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private RemoteViews views(int layout, boolean big) {
        Context ctx = getContext();
        RemoteViews rv = new RemoteViews(ctx.getPackageName(), layout);
        rv.setTextViewText(R.id.n_label, label);
        rv.setTextViewText(R.id.n_title, title);
        long elapsedBase = SystemClock.elapsedRealtime() + (base - System.currentTimeMillis());
        rv.setChronometer(R.id.n_chrono, elapsedBase, null, true);
        rv.setChronometerCountDown(R.id.n_chrono, down);
        if (big) {
            rv.setTextViewText(R.id.n_text, text);
            rv.setViewVisibility(R.id.n_btns, down ? View.VISIBLE : View.GONE);
            rv.setOnClickPendingIntent(R.id.n_add, action("add30", 1));
            rv.setOnClickPendingIntent(R.id.n_skip, action("skip", 2));
            boolean st = stLabel.length() > 0;
            rv.setViewVisibility(R.id.n_st, st ? View.VISIBLE : View.GONE);
            if (st) {
                rv.setTextViewText(R.id.n_st_label, stLabel);
                rv.setTextViewText(R.id.n_st_name, stName);
                rv.setTextViewText(R.id.n_st_sub, stSub);
                if (stImg != null) { rv.setImageViewBitmap(R.id.n_st_img, stImg); rv.setViewVisibility(R.id.n_st_img, View.VISIBLE); }
                else rv.setViewVisibility(R.id.n_st_img, View.GONE);
            }
        }
        return rv;
    }

    private void post() {
        ensureChannel();
        Context ctx = getContext();
        Intent open = ctx.getPackageManager().getLaunchIntentForPackage(ctx.getPackageName());
        if (open != null) open.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = open == null ? null : PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        int icon = ctx.getResources().getIdentifier("ic_stat_palestra", "drawable", ctx.getPackageName());
        if (icon == 0) icon = ctx.getApplicationInfo().icon;
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL)
            .setSmallIcon(icon)
            .setColor(0xFFFF6A00)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
            .setCustomContentView(views(R.layout.notif_session, false))
            .setCustomBigContentView(views(R.layout.notif_session_big, true))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(false)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW);
        if (pi != null) b.setContentIntent(pi);
        try { NotificationManagerCompat.from(ctx).notify(ID, b.build()); } catch (SecurityException e) {}
    }

    /** { mode: 'rest'|'set', title, text, base (ms), sessionStart (ms), setTitle, setText } */
    @PluginMethod
    public void show(PluginCall call) {
        try {
            String mode = call.getString("mode", "set");
            sessionStart = (long) call.getDouble("sessionStart", (double) System.currentTimeMillis()).doubleValue();
            setTitle = call.getString("setTitle", "");
            setText = call.getString("setText", "");
            if ("rest".equals(mode)) {
                down = true; label = "RECUPERO";
                base = (long) call.getDouble("base", (double) System.currentTimeMillis()).doubleValue();
                title = call.getString("title", ""); text = call.getString("text", "");
            } else {
                showSet();
            }
            stLabel = call.getString("stLabel", "");
            stName = call.getString("stName", "");
            stSub = call.getString("stSub", "");
            String b64 = call.getString("stImg", "");
            if (b64.length() == 0) { stImg = null; stImgB64 = ""; }
            else if (!b64.equals(stImgB64)) {
                try { byte[] raw = Base64.decode(b64, Base64.DEFAULT); stImg = BitmapFactory.decodeByteArray(raw, 0, raw.length); stImgB64 = b64; }
                catch (Exception e) { stImg = null; stImgB64 = ""; }
            }
            post();
            call.resolve();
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
