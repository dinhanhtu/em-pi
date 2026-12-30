package us.ninosh.empi;

import android.app.Activity;
import android.app.AlertDialog;
import android.text.InputFilter;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.List;

/** Pairing the phones the PC's lock watches: find the phone, scan the WiFi, pick a device, name or unpair one (web panel "Devices" fold of the Lock card). */
final class PcPhonesCard {
    private final Activity host;
    private final Palette p;
    private final PcScreen.Write write;
    private final TextView status;
    private final LinearLayout paired;
    private final LinearLayout seen;
    private final Button find;
    private final Button scan;
    private final Button fold;
    private final List<TextView> pairedTexts = new ArrayList<>();
    private final List<TextView> seenTexts = new ArrayList<>();
    private String pairedKey = "";
    private String seenKey = "";
    private PcPhones phones;

    PcPhonesCard(Activity host, Palette p, Card card, PcScreen.Write write) {
        this.host = host;
        this.p = p;
        this.write = write;
        card.body.addView(UiKit.text(host, "Phones", 16, p.text, true));
        status = UiKit.text(host, "Reading\u2026", 13, p.muted, false);
        card.body.addView(status, UiKit.wide(host, 4));
        paired = UiKit.column(host);
        card.body.addView(paired, UiKit.wide(host, 0));
        find = UiKit.button(host, p, "Find my phone", UiKit.PLAIN, v -> {
            Button self = (Button) v;
            self.setEnabled(false);
            self.setText("Looking\u2026");
            write.post("/pcnode/api/lock", PcPhones.findBody(), () -> {
                self.setEnabled(phones != null);
                self.setText("Find my phone");
            });
        });
        scan = UiKit.button(host, p, "Scan WiFi", UiKit.PLAIN, v -> write.post("/pcnode/api/lock", PcPhones.scanBody()));
        card.body.addView(UiKit.bar(host, find, scan), UiKit.wide(host, 8));
        seen = UiKit.column(host);
        seen.setVisibility(View.GONE);
        fold = UiKit.button(host, p, "Devices on this WiFi \u25be", UiKit.PLAIN, v -> {
            boolean open = seen.getVisibility() != View.VISIBLE;
            seen.setVisibility(open ? View.VISIBLE : View.GONE);
            paintFold();
        });
        card.body.addView(fold, UiKit.wide(host, 8));
        card.body.addView(seen, UiKit.wide(host, 0));
    }

    private void paintFold() {
        boolean open = seen.getVisibility() == View.VISIBLE;
        int n = phones == null ? 0 : phones.neighbors.size();
        fold.setText("Devices on this WiFi" + (n == 0 ? "" : " (" + n + ")") + (open ? " \u25b4" : " \u25be"));
    }

    /** `ph` null: this PC's pcnode has no lock card (an older one), and the buttons would only fail. */
    void show(PcPhones ph) {
        phones = ph;
        find.setEnabled(ph != null);
        scan.setEnabled(ph != null);
        fold.setEnabled(ph != null);
        if (ph == null) {
            status.setText("This PC's panel has no lock, so no phone to pair.");
            return;
        }
        status.setText(ph.summary());
        paintFold();
        StringBuilder pk = new StringBuilder();
        for (PcPhones.Target t : ph.targets) pk.append(t.ip).append('|');
        if (!pk.toString().equals(pairedKey)) {
            pairedKey = pk.toString();
            pairedTexts.clear();
            paired.removeAllViews();
            for (PcPhones.Target t : ph.targets) {
                TextView line = UiKit.text(host, "", 13, p.text, false);
                pairedTexts.add(line);
                addRow(paired, line, UiKit.button(host, p, "Unpair", UiKit.PLAIN, v -> write.post("/pcnode/api/lock", PcPhones.unpairBody(t.ip))));
            }
        }
        for (int i = 0; i < ph.targets.size(); i++) pairedTexts.get(i).setText(ph.pairedLine(ph.targets.get(i)));
        StringBuilder sk = new StringBuilder();
        for (PcPhones.Neighbor n : ph.neighbors) sk.append(n.ip).append('|').append(n.mac).append('|').append(ph.isPaired(n)).append('|').append(ph.nameOf(n)).append(';');
        if (!sk.toString().equals(seenKey)) {
            seenKey = sk.toString();
            seenTexts.clear();
            seen.removeAllViews();
            for (PcPhones.Neighbor n : ph.neighbors) {
                TextView line = UiKit.text(host, "", 13, p.text, false);
                seenTexts.add(line);
                Button name = n.mac.isEmpty() ? null : UiKit.button(host, p, ph.nameOf(n).isEmpty() ? "Name" : "Rename", UiKit.PLAIN, v -> askName(n.mac, ph.nameOf(n)));
                Button mine = ph.isPaired(n) ? null : UiKit.button(host, p, "This is my phone", UiKit.PLAIN, v -> write.post("/pcnode/api/lock", ph.pairBody(n)));
                addRow(seen, line, name, mine);
            }
        }
        for (int i = 0; i < ph.neighbors.size(); i++) seenTexts.get(i).setText(ph.neighborLine(ph.neighbors.get(i)));
    }

    private void addRow(LinearLayout into, TextView line, Button... buttons) {
        LinearLayout row = UiKit.column(host);
        row.addView(line, UiKit.wide(host, 0));
        row.addView(UiKit.bar(host, buttons), UiKit.wide(host, 4));
        into.addView(row, UiKit.wide(host, 10));
    }

    /** An empty name takes the old one away. */
    private void askName(String mac, String current) {
        EditText field = new EditText(host);
        field.setSingleLine(true);
        field.setHint("Name this device");
        field.setTextColor(p.text);
        field.setHintTextColor(p.muted);
        field.setFilters(new InputFilter[] {new InputFilter.LengthFilter(PcPhones.NAME_MAX)});
        field.setText(current);
        field.setSelection(field.getText().length());
        LinearLayout box = UiKit.column(host);
        int pad = UiKit.dp(host, 16);
        box.setPadding(pad, pad / 2, pad, 0);
        box.addView(field, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        new AlertDialog.Builder(host).setTitle(current.isEmpty() ? "Name this device" : "Rename this device").setView(box)
            .setPositiveButton("Save", (d, w) -> write.post("/pcnode/api/lock", PcPhones.nameBody(mac, field.getText().toString().trim())))
            .setNegativeButton("Cancel", null).show();
    }
}
