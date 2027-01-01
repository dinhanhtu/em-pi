// tinyasr-cli <models-dir> <wav> [en|vi|auto]: a 16 kHz mono 16-bit wav in, its words on stdout, the language used on stderr.
// Only English and Vietnamese are wired: "auto" lets tinylid pick between them. Built by build.sh against libtinyasr.a.
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include "tinyasr.h"
#include "tinylid.h"

static uint8_t *slurp(const char *path, size_t *len) {
  FILE *f = fopen(path, "rb");
  if (!f) return NULL;
  fseek(f, 0, SEEK_END);
  long n = ftell(f);
  fseek(f, 0, SEEK_SET);
  uint8_t *b = malloc(n > 0 ? (size_t)n : 1);
  if (b && fread(b, 1, (size_t)n, f) != (size_t)n) { free(b); b = NULL; }
  fclose(f);
  if (b) *len = (size_t)n;
  return b;
}

static uint32_t le32(const uint8_t *p) { return p[0] | p[1] << 8 | p[2] << 16 | (uint32_t)p[3] << 24; }

// ffmpeg's wav: RIFF header, optional LIST chunk, then "data" with s16le samples.
static float *decode_wav(const uint8_t *b, size_t len, size_t *n) {
  if (len < 12 || memcmp(b, "RIFF", 4) || memcmp(b + 8, "WAVE", 4)) return NULL;
  for (size_t at = 12; at + 8 <= len;) {
    size_t size = le32(b + at + 4);
    if (!memcmp(b + at, "data", 4)) {
      if (at + 8 + size > len) size = len - at - 8; // a streamed wav may claim more than it holds
      *n = size / 2;
      float *pcm = malloc((*n ? *n : 1) * sizeof *pcm);
      for (size_t i = 0; pcm && i < *n; i++) pcm[i] = (int16_t)(b[at + 8 + 2 * i] | b[at + 9 + 2 * i] << 8) / 32768.0f;
      return pcm;
    }
    at += 8 + size + (size & 1);
  }
  return NULL;
}

static void put_utf8(unsigned c) {
  if (c < 0x80) putchar(c);
  else if (c < 0x800) { putchar(0xC0 | c >> 6); putchar(0x80 | (c & 63)); }
  else { putchar(0xE0 | c >> 12); putchar(0x80 | ((c >> 6) & 63)); putchar(0x80 | (c & 63)); }
}

static int first_word = 1;

// Words arrive as [{"text":"Hello,","start":0.5,"end":0.9,"join":true?}, ...]: print each text, a space between unless the word joins.
static void print_words(const char *json) {
  for (const char *p = json; (p = strchr(p, '{'));) {
    const char *end = p;
    for (int in_str = 0; *end && (in_str || *end != '}'); end++) {
      if (*end == '\\' && in_str) end++;
      else if (*end == '"') in_str = !in_str;
    }
    const char *t = strstr(p, "\"text\":\"");
    const char *join = strstr(p, "\"join\":true");
    if (t && t < end) {
      if (!first_word && !(join && join < end)) putchar(' ');
      first_word = 0;
      for (const char *c = t + 8; *c && *c != '"'; c++) {
        if (*c != '\\') { putchar(*c); continue; }
        c++;
        if (*c == 'u') { put_utf8((unsigned)strtoul((char[5]){c[1], c[2], c[3], c[4], 0}, NULL, 16)); c += 4; }
        else putchar(*c == 'n' || *c == 't' ? ' ' : *c);
      }
    }
    p = *end ? end + 1 : end;
  }
}

static int fail(const char *what, const char *why) {
  fprintf(stderr, "tinyasr-cli: %s: %s\n", what, why);
  return 1;
}

int main(int argc, char **argv) {
  if (argc < 3) return fail("usage", "tinyasr-cli <models-dir> <wav> [en|vi|auto]");
  const char *dir = argv[1], *want = argc > 3 ? argv[3] : "auto";
  char path[1024], err[512] = "";

  size_t wav_len, n;
  uint8_t *wav = slurp(argv[2], &wav_len);
  if (!wav) return fail(argv[2], "cannot read");
  float *pcm = decode_wav(wav, wav_len, &n);
  free(wav);
  if (!pcm) return fail(argv[2], "not a wav with a data chunk");

  char vad_path[1024];
  snprintf(vad_path, sizeof vad_path, "%s/silero_vad.onnx", dir);
  size_t vad_len;
  uint8_t *vad = slurp(vad_path, &vad_len);
  if (!vad) return fail(vad_path, "cannot read");

  char lang[32] = "";
  float p = 1;
  if (!strcmp(want, "auto")) {
    snprintf(path, sizeof path, "%s/tinylid.bin", dir);
    size_t lid_len;
    uint8_t *lid_bytes = slurp(path, &lid_len);
    if (!lid_bytes) return fail(path, "cannot read");
    TinylidModel *lid = tinylid_load(lid_bytes, lid_len);
    free(lid_bytes);
    if (!lid || tinylid_set_vad(lid, vad, vad_len) != 0) return fail(path, "not a tinylid model");
    // English first: with no speech found, or nothing sure, the message box is still English.
    if (tinylid_detect(lid, pcm, n, "en,vi", lang, sizeof lang, &p) != 1) return 0;
    tinylid_free(lid);
  } else {
    snprintf(lang, sizeof lang, "%s", want);
  }
  if (strcmp(lang, "en") && strcmp(lang, "vi")) return fail(lang, "only en and vi are set up");

  snprintf(path, sizeof path, "%s/%s.tzf", dir, !strcmp(lang, "en") ? "en-ru-uk" : "vi");
  tinyasr_models *m = tinyasr_load_file(path, vad_path, err, sizeof err);
  if (!m) return fail(path, err);
  tinyasr_set_threads(m, 4);
  tinyasr_file *f = tinyasr_file_new(m, lang, 0, err, sizeof err);
  if (!f) return fail(lang, err);

  fprintf(stderr, "lang=%s p=%.2f\n", lang, p);
  const char *words;
  for (size_t at = 0; at < n; at += 16000) { // one second at a time, so the library's window stays small
    tinyasr_file_push(f, pcm + at, n - at < 16000 ? n - at : 16000);
    while ((words = tinyasr_file_next(f))) print_words(words);
  }
  tinyasr_file_finish(f);
  while ((words = tinyasr_file_next(f))) print_words(words);
  putchar('\n');
  tinyasr_file_free(f);
  tinyasr_free(m);
  return 0;
}
