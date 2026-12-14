# Host unit tests (lesson 114): compiled with the PC's gcc (MinGW), not the ARM toolchain.
# Build and run:  python tools/build.py <this folder>   --test
#           or:   ctest --test-dir build --output-on-failure
cmake_minimum_required(VERSION 3.13)
project(host_tests C)
set(CMAKE_C_STANDARD 11)
add_compile_options(-Wall -Wextra)

# The course's third_party folder; adjust the number of ../ if you move this project.
set(THIRD_PARTY ${CMAKE_CURRENT_LIST_DIR}/../../../third_party)
add_library(unity STATIC ${THIRD_PARTY}/Unity/src/unity.c)
target_include_directories(unity PUBLIC ${THIRD_PARTY}/Unity/src)

# Code under test: plain C with no hardware access. The Pico project 0114-imu-pico uses the same fusion.c.
add_library(fusion STATIC src/fusion.c)
target_include_directories(fusion PUBLIC src)
if(NOT WIN32)
  target_link_libraries(fusion m)   # atan2f lives in libm outside Windows
endif()

enable_testing()
add_executable(test_fusion test/test_fusion.c)
target_link_libraries(test_fusion fusion unity)
add_test(NAME fusion COMMAND test_fusion)
