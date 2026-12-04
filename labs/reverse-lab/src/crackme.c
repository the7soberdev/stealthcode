/*
 * crackme.c — StealthCode reverse-lab target.
 *
 * The expected password is stored obfuscated in .rodata. Each byte is the
 * plaintext byte XOR 0x5A, and main() rebuilds the plaintext on the stack
 * before comparing it with the supplied input. The check is a plain strcmp,
 * so it is solvable both statically (dump .rodata, XOR the bytes) and
 * dynamically (break on strcmp, read the second argument).
 *
 * Build with labs/reverse-lab/build.sh:
 *   crackme           -O0 -g, full symbols and DWARF
 *   crackme-stripped  -O0 -s, symbol table removed
 */

#include <stdio.h>
#include <string.h>

#define KEY 0x5AU

static const unsigned char enc[] = {
    0x28, 0x69, 0x2c, 0x69, 0x28, 0x6f, 0x69, 0x77, 0x37, 0x69
};

static void derive(char *out, size_t n)
{
    size_t i;

    for (i = 0; i < n; i++)
        out[i] = (char)(enc[i] ^ KEY);
    out[n] = '\0';
}

int main(int argc, char **argv)
{
    char input[64];
    char want[sizeof enc + 1];

    derive(want, sizeof enc);

    if (argc > 1) {
        snprintf(input, sizeof input, "%s", argv[1]);
    } else {
        if (fgets(input, sizeof input, stdin) == NULL)
            return 2;
        input[strcspn(input, "\n")] = '\0';
    }

    if (strcmp(input, want) == 0) {
        puts("access granted");
        return 0;
    }

    puts("access denied");
    return 1;
}
