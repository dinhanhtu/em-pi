package us.ninosh.empi;

import java.nio.charset.StandardCharsets;

/**
 * A QR code for a short text (byte mode, error correction level M, versions 1 to 40), drawn as a grid of modules.
 * Written for the pairing code on Devices, so no library has to be added to the app; the layout follows the ISO 18004
 * steps (function patterns, codewords in the zigzag, the best of eight masks, format and version bits).
 */
final class QrCode {
    final int size;
    private final boolean[][] dark;
    private final boolean[][] fixed;

    /** The code for `text` with the lowest-penalty mask; throws IllegalArgumentException when it does not fit in version 40. */
    static QrCode of(String text) {
        return of(text, -1);
    }

    /** `mask` 0 to 7 forces that mask (used by tests); -1 picks the best. */
    static QrCode of(String text, int mask) {
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        int version = QrData.versionFor(bytes.length);
        QrCode q = new QrCode(version, QrData.codewords(version, bytes));
        if (mask >= 0) {
            q.applyMask(mask);
            q.drawFormat(mask);
            return q;
        }
        int best = 0;
        int lowest = Integer.MAX_VALUE;
        for (int m = 0; m < 8; m++) {
            q.applyMask(m);
            q.drawFormat(m);
            int score = QrPenalty.of(q.dark, q.size);
            if (score < lowest) {
                lowest = score;
                best = m;
            }
            q.applyMask(m); // the same mask again takes it off
        }
        q.applyMask(best);
        q.drawFormat(best);
        return q;
    }

    boolean dark(int x, int y) {
        return dark[y][x];
    }

    private QrCode(int version, byte[] words) {
        size = version * 4 + 17;
        dark = new boolean[size][size];
        fixed = new boolean[size][size];
        drawFunctionPatterns(version);
        drawFormat(0);
        drawCodewords(words);
    }

    private void set(int x, int y, boolean on) {
        dark[y][x] = on;
        fixed[y][x] = true;
    }

    private void drawFunctionPatterns(int version) {
        for (int i = 0; i < size; i++) {
            set(6, i, i % 2 == 0);
            set(i, 6, i % 2 == 0);
        }
        drawFinder(3, 3);
        drawFinder(size - 4, 3);
        drawFinder(3, size - 4);
        int[] at = QrData.alignmentPositions(version, size);
        for (int i = 0; i < at.length; i++) {
            for (int j = 0; j < at.length; j++) {
                boolean corner = (i == 0 && j == 0) || (i == 0 && j == at.length - 1) || (i == at.length - 1 && j == 0);
                if (!corner) drawAlignment(at[i], at[j]);
            }
        }
        if (version >= 7) drawVersion(version);
    }

    private void drawFinder(int cx, int cy) {
        for (int dy = -4; dy <= 4; dy++) {
            for (int dx = -4; dx <= 4; dx++) {
                int ring = Math.max(Math.abs(dx), Math.abs(dy));
                int x = cx + dx;
                int y = cy + dy;
                if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, ring != 2 && ring != 4);
            }
        }
    }

    private void drawAlignment(int cx, int cy) {
        for (int dy = -2; dy <= 2; dy++) {
            for (int dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) != 1);
        }
    }

    /** The 15 format bits (level M and the mask, with their BCH check) beside the finders. */
    private void drawFormat(int mask) {
        int data = mask; // level M is 0b00
        int rem = data;
        for (int i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        int bits = ((data << 10) | rem) ^ 0x5412;
        for (int i = 0; i <= 5; i++) set(8, i, bit(bits, i));
        set(8, 7, bit(bits, 6));
        set(8, 8, bit(bits, 7));
        set(7, 8, bit(bits, 8));
        for (int i = 9; i < 15; i++) set(14 - i, 8, bit(bits, i));
        for (int i = 0; i < 8; i++) set(size - 1 - i, 8, bit(bits, i));
        for (int i = 8; i < 15; i++) set(8, size - 15 + i, bit(bits, i));
        set(8, size - 8, true);
    }

    private void drawVersion(int version) {
        int rem = version;
        for (int i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
        int bits = (version << 12) | rem;
        for (int i = 0; i < 18; i++) {
            int a = size - 11 + i % 3;
            int b = i / 3;
            set(a, b, bit(bits, i));
            set(b, a, bit(bits, i));
        }
    }

    private void drawCodewords(byte[] words) {
        int i = 0;
        for (int right = size - 1; right >= 1; right -= 2) {
            if (right == 6) right = 5; // the vertical timing line is skipped
            for (int vert = 0; vert < size; vert++) {
                for (int j = 0; j < 2; j++) {
                    int x = right - j;
                    boolean upward = ((right + 1) & 2) == 0;
                    int y = upward ? size - 1 - vert : vert;
                    if (!fixed[y][x] && i < words.length * 8) {
                        dark[y][x] = bit(words[i >>> 3], 7 - (i & 7));
                        i++;
                    }
                }
            }
        }
    }

    private void applyMask(int mask) {
        for (int y = 0; y < size; y++) {
            for (int x = 0; x < size; x++) {
                if (!fixed[y][x] && masked(mask, x, y)) dark[y][x] = !dark[y][x];
            }
        }
    }

    private static boolean masked(int mask, int x, int y) {
        switch (mask) {
            case 0: return (x + y) % 2 == 0;
            case 1: return y % 2 == 0;
            case 2: return x % 3 == 0;
            case 3: return (x + y) % 3 == 0;
            case 4: return (x / 3 + y / 2) % 2 == 0;
            case 5: return x * y % 2 + x * y % 3 == 0;
            case 6: return (x * y % 2 + x * y % 3) % 2 == 0;
            default: return ((x + y) % 2 + x * y % 3) % 2 == 0;
        }
    }

    private static boolean bit(int value, int i) {
        return ((value >>> i) & 1) != 0;
    }
}
