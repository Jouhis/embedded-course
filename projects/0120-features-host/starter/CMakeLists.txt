# Host unit tests (lesson 120): compiled with the PC's gcc (MinGW), not the ARM toolchain.
# Build and run:  python tools/build.py <this folder> --test
#           or:   ctest --test-dir build --output-on-failure
cmake_minimum_required(VERSION 3.13)
project(host_tests C)
set(CMAKE_C_STANDARD 11)
add_compile_options(-Wall -Wextra)

# The course's third_party folder; adjust the number of ../ if you move this project.
set(THIRD_PARTY ${CMAKE_CURRENT_LIST_DIR}/../../../third_party)
add_library(unity STATIC ${THIRD_PARTY}/Unity/src/unity.c)
target_include_directories(unity PUBLIC ${THIRD_PARTY}/Unity/src)

# Code under test: plain C with no hardware access. fft.c is lesson 117's.
add_library(features STATIC src/features.c src/fft.c)
# src/features.h shares its name with a C library header: glibc's <math.h> includes <features.h>.
# On Linux, -I src would put ours in its place and break <math.h>, so src is searched only for
# #include "..." (-iquote); the library's own <...> includes still find the system headers.
target_compile_options(features PUBLIC "SHELL:-iquote ${CMAKE_CURRENT_LIST_DIR}/src")
if(NOT WIN32)
  target_link_libraries(features m)
endif()

enable_testing()
add_executable(test_features test/test_features.c)
target_link_libraries(test_features features unity)
add_test(NAME features COMMAND test_features)
