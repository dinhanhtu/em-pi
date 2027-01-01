package us.ninosh.empi;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.widget.EditText;

import java.util.ArrayList;
import java.util.List;

/**
 * The message box. When what is typed is the start of a recent message, the rest of it is drawn after the caret as grey ghost
 * text (the web's GhostLayer); {@link #accept} fills the box with it, and so do Tab and the right arrow of a hardware keyboard.
 */
final class ComposeField extends EditText {
    private final Paint ghost = new Paint(Paint.ANTI_ALIAS_FLAG);
    private List<String> recent = new ArrayList<>();
    private String hit;
    private Runnable onHit;
    private Runnable onCheck;
    private boolean caseBlind;

    ComposeField(Context ctx, Palette p, String hint) {
        super(ctx);
        setHint(hint);
        setHintTextColor(p.muted);
        setTextColor(p.text);
        setTextSize(TypedValue.COMPLEX_UNIT_SP, UiKit.sp(ctx, 15));
        setBackground(UiKit.shape(ctx, Palette.mix(p.bg, p.surface, p.dark ? 0.55f : 0.0f), p.border, 1, 12));
        setPadding(UiKit.dp(ctx, 12), UiKit.dp(ctx, 10), UiKit.dp(ctx, 12), UiKit.dp(ctx, 10));
        setMinHeight(UiKit.dp(ctx, 44));
        setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        setGravity(Gravity.CENTER_VERTICAL);
        // grows with the text like the web's field-sizing box, up to the 40vh its composer stack allows, then scrolls
        setMaxHeight(ctx.getResources().getDisplayMetrics().heightPixels * 2 / 5);
        ghost.setColor(p.muted);
    }

    /** Runs `r` after every change of the text. */
    void changed(Runnable r) {
        addTextChangedListener(new TextWatcher() {
            @Override
            public void beforeTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void onTextChanged(CharSequence s, int a, int b, int c) {}

            @Override
            public void afterTextChanged(Editable s) {
                r.run();
            }
        });
    }

    /** Runs `r` when Ctrl-G is pressed on a hardware keyboard: the grammar check. */
    void onCheck(Runnable r) {
        onCheck = r;
    }

    /** The pane page's compact message box (web `.pane-mini .composer textarea`). */
    void compact() {
        setPadding(UiKit.dp(getContext(), 14), UiKit.dp(getContext(), 7), UiKit.dp(getContext(), 14), UiKit.dp(getContext(), 7));
        setMinHeight(UiKit.dp(getContext(), 38));
    }

    /** Completes from names, not messages: case is ignored, as in the web's name box. */
    void caseBlind() {
        caseBlind = true;
    }

    void recent(List<String> messages) {
        recent = messages;
        look();
    }

    /** Called whenever the suggestion changes, so the box can offer a button for it. */
    void onHit(Runnable r) {
        onHit = r;
    }

    /** The whole recent message the typed text continues, or null. */
    String hit() {
        return hit;
    }

    /** Recomputes the suggestion: only at the end of a one-line text, as in the web. */
    void look() {
        if (recent == null) return; // the TextView constructor reports its first text before this class is set up
        String line = getText().toString();
        boolean atEnd = getSelectionStart() == getSelectionEnd() && getSelectionEnd() == line.length();
        // A line that wraps has no room beside it for the ghost.
        boolean oneLine = getLayout() == null || getLayout().getLineCount() <= 1;
        String next = !atEnd || !oneLine ? null : caseBlind ? ComposeGhost.completeName(recent, line) : ComposeGhost.complete(recent, line);
        if (next == null ? hit == null : next.equals(hit)) {
            invalidate();
            return;
        }
        hit = next;
        invalidate();
        if (onHit != null) onHit.run();
    }

    boolean accept() {
        String whole = hit;
        if (whole == null) return false;
        // setText recomputes the suggestion, and a full message has none left: `hit` is null by the next line
        setText(whole);
        setSelection(whole.length());
        return true;
    }

    @Override
    protected void onSelectionChanged(int start, int end) {
        super.onSelectionChanged(start, end);
        look();
    }

    @Override
    protected void onTextChanged(CharSequence text, int start, int lengthBefore, int lengthAfter) {
        super.onTextChanged(text, start, lengthBefore, lengthAfter);
        look();
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_G && event.isCtrlPressed() && onCheck != null) {
            onCheck.run();
            return true;
        }
        if ((keyCode == KeyEvent.KEYCODE_TAB || keyCode == KeyEvent.KEYCODE_DPAD_RIGHT) && accept()) return true;
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (hit == null || getLayout() == null) return;
        String line = getText().toString();
        ghost.setTextSize(getTextSize());
        ghost.setTypeface(getTypeface());
        float x = getCompoundPaddingLeft() - getScrollX() + getLayout().getLineRight(0);
        canvas.drawText(hit.substring(line.length()), x, getExtendedPaddingTop() + getLayout().getLineBaseline(0), ghost);
    }
}
