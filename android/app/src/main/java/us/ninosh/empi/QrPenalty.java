package us.ninosh.empi;

/** The four ISO 18004 penalty rules that rank the eight masks: long runs, 2x2 blocks, finder-like patterns and the share of dark modules. */
final class QrPenalty {
    private static final boolean[] FINDER_A = bits("10111010000");
    private static final boolean[] FINDER_B = bits("00001011101");

    private QrPenalty() {}

    static int of(boolean[][] m, int size) {
        int score = 0;
        int dark = 0;
        for (int a = 0; a < size; a++) {
            score += runs(m, size, a, true) + runs(m, size, a, false);
            for (int b = 0; b < size; b++) {
                if (m[a][b]) dark++;
                if (a + 1 < size && b + 1 < size && m[a][b] == m[a][b + 1] && m[a][b] == m[a + 1][b] && m[a][b] == m[a + 1][b + 1]) score += 3;
                if (b + 11 <= size && (finder(m, a, b, true))) score += 40;
                if (a + 11 <= size && (finder(m, b, a, false))) score += 40;
            }
        }
        int total = size * size;
        int steps = (Math.abs(dark * 20 - total * 10) + total - 1) / total - 1;
        return score + Math.max(0, steps) * 10;
    }

    /** Runs of five or more equal modules along row `a` (or column `a`). */
    private static int runs(boolean[][] m, int size, int a, boolean row) {
        int score = 0;
        int run = 1;
        for (int i = 1; i <= size; i++) {
            boolean same = i < size && (row ? m[a][i] == m[a][i - 1] : m[i][a] == m[i - 1][a]);
            if (same) {
                run++;
                continue;
            }
            if (run >= 5) score += run - 2;
            run = 1;
        }
        return score;
    }

    /** The 1:1:3:1:1 pattern with four light modules on one side, starting at (x, y) and going right (row) or down. */
    private static boolean finder(boolean[][] m, int y, int x, boolean row) {
        boolean a = true;
        boolean b = true;
        for (int i = 0; i < 11 && (a || b); i++) {
            boolean v = row ? m[y][x + i] : m[x + i][y];
            a &= v == FINDER_A[i];
            b &= v == FINDER_B[i];
        }
        return a || b;
    }

    private static boolean[] bits(String s) {
        boolean[] out = new boolean[s.length()];
        for (int i = 0; i < out.length; i++) out[i] = s.charAt(i) == '1';
        return out;
    }
}
