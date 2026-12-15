/* crc16.h: CRC-16/CCITT-FALSE, as in lesson 107: polynomial 0x1021, initial value 0xFFFF,
 * no reflection, no final XOR. Bitwise, so it needs no table in RAM or flash. */
#ifndef CRC16_H
#define CRC16_H

#include <stddef.h>
#include <stdint.h>

uint16_t crc16_ccitt_false(const uint8_t *data, size_t len);

#endif /* CRC16_H */
