package us.ninosh.empi;

/** What a QR code of level M carries: the version that fits, the data and Reed-Solomon codewords, and where the alignment marks go. */
final class QrData {
    /** Error correction codewords per block and number of blocks, by version (index 0 unused), level M. */
    private static final int[] ECC_PER_BLOCK = {-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28};
    private static final int[] BLOCKS = {-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49};

    private QrData() {}

    /** The smallest version whose data area holds `length` bytes in byte mode. */
    static int versionFor(int length) {
        for (int v = 1; v <= 40; v++) {
            int countBits = v <= 9 ? 8 : 16;
            if (4 + countBits + 8 * length <= dataWords(v) * 8) return v;
        }
        throw new IllegalArgumentException("Too long for a QR code.");
    }

    private static int rawModules(int v) {
        int result = (16 * v + 128) * v + 64;
        if (v >= 2) {
            int marks = v / 7 + 2;
            result -= (25 * marks - 10) * marks - 55;
            if (v >= 7) result -= 36;
        }
        return result;
    }

    private static int dataWords(int v) {
        return rawModules(v) / 8 - ECC_PER_BLOCK[v] * BLOCKS[v];
    }

    /** The data (mode, length, bytes, padding) with each block's error correction, interleaved for placing. */
    static byte[] codewords(int version, byte[] text) {
        int capacity = dataWords(version);
        BitBuffer bits = new BitBuffer();
        bits.add(0x4, 4);
        bits.add(text.length, version <= 9 ? 8 : 16);
        for (byte b : text) bits.add(b & 0xFF, 8);
        bits.add(0, Math.min(4, capacity * 8 - bits.length));
        bits.add(0, (8 - bits.length % 8) % 8);
        byte[] data = new byte[capacity];
        System.arraycopy(bits.bytes(), 0, data, 0, bits.length / 8);
        for (int i = bits.length / 8, pad = 0xEC; i < capacity; i++, pad ^= 0xEC ^ 0x11) data[i] = (byte) pad;

        int blocks = BLOCKS[version];
        int eccLen = ECC_PER_BLOCK[version];
        int rawWords = rawModules(version) / 8;
        int shortBlocks = blocks - rawWords % blocks;
        int shortLen = rawWords / blocks;
        int[] divisor = divisor(eccLen);
        byte[][] dat = new byte[blocks][];
        byte[][] ecc = new byte[blocks][];
        for (int i = 0, k = 0; i < blocks; i++) {
            int len = shortLen - eccLen + (i < shortBlocks ? 0 : 1);
            dat[i] = new byte[len];
            System.arraycopy(data, k, dat[i], 0, len);
            k += len;
            ecc[i] = remainder(dat[i], divisor);
        }
        byte[] out = new byte[rawWords];
        int at = 0;
        for (int i = 0; i <= shortLen - eccLen; i++) {
            for (byte[] d : dat) if (i < d.length) out[at++] = d[i];
        }
        for (int i = 0; i < eccLen; i++) {
            for (byte[] e : ecc) out[at++] = e[i];
        }
        return out;
    }

    /** Centres of the alignment marks along one axis (empty for version 1). */
    static int[] alignmentPositions(int version, int size) {
        if (version == 1) return new int[0];
        int n = version / 7 + 2;
        int step = version == 32 ? 26 : (version * 4 + n * 2 + 1) / (n * 2 - 2) * 2;
        int[] at = new int[n];
        at[0] = 6;
        for (int i = n - 1, pos = size - 7; i >= 1; i--, pos -= step) at[i] = pos;
        return at;
    }

    private static int[] divisor(int degree) {
        int[] result = new int[degree];
        result[degree - 1] = 1;
        int root = 1;
        for (int i = 0; i < degree; i++) {
            for (int j = 0; j < degree; j++) {
                result[j] = multiply(result[j], root);
                if (j + 1 < degree) result[j] ^= result[j + 1];
            }
            root = multiply(root, 2);
        }
        return result;
    }

    private static byte[] remainder(byte[] data, int[] divisor) {
        int[] rem = new int[divisor.length];
        for (byte b : data) {
            int factor = (b & 0xFF) ^ rem[0];
            System.arraycopy(rem, 1, rem, 0, rem.length - 1);
            rem[rem.length - 1] = 0;
            for (int i = 0; i < rem.length; i++) rem[i] ^= multiply(divisor[i], factor);
        }
        byte[] out = new byte[rem.length];
        for (int i = 0; i < rem.length; i++) out[i] = (byte) rem[i];
        return out;
    }

    /** Product in GF(256) with the polynomial 0x11D. */
    private static int multiply(int x, int y) {
        int z = 0;
        for (int i = 7; i >= 0; i--) {
            z = (z << 1) ^ ((z >>> 7) * 0x11D);
            z ^= ((y >>> i) & 1) * x;
        }
        return z;
    }

    private static final class BitBuffer {
        private byte[] buf = new byte[64];
        int length;

        void add(int value, int count) {
            for (int i = count - 1; i >= 0; i--, length++) {
                if (length / 8 == buf.length) buf = java.util.Arrays.copyOf(buf, buf.length * 2);
                if (((value >>> i) & 1) != 0) buf[length / 8] |= (byte) (0x80 >>> (length % 8));
            }
        }

        byte[] bytes() {
            return buf;
        }
    }
}
