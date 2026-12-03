#include <errno.h>
#include <libgen.h>
#include <limits.h>
#include <mach-o/dyld.h>
#include <spawn.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/wait.h>
#include <unistd.h>

extern char **environ;

int main(int argc, char **argv) {
    char executable[PATH_MAX];
    uint32_t capacity = sizeof executable;
    if (_NSGetExecutablePath(executable, &capacity) != 0) return 1;

    char runner[PATH_MAX];
    int written = snprintf(runner, sizeof runner, "%s/../Resources/ReviewRunner", dirname(executable));
    if (written < 0 || (size_t)written >= sizeof runner) return 1;

    char **arguments = calloc((size_t)argc + 2, sizeof *arguments);
    if (!arguments) return 1;
    arguments[0] = "/bin/bash";
    arguments[1] = runner;
    for (int i = 1; i < argc; ++i) arguments[i + 1] = argv[i];

    pid_t child;
    int error = posix_spawn(&child, "/bin/bash", NULL, NULL, arguments, environ);
    free(arguments);
    if (error) return 1;

    int status;
    while (waitpid(child, &status, 0) < 0) {
        if (errno != EINTR) return 1;
    }
    return WIFEXITED(status) ? WEXITSTATUS(status) : 1;
}
