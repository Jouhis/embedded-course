// Lesson 109: Wi-Fi, TCP/IP and MQTT on the Pico 2 W.
// The Pico joins Wokwi's virtual access point, looks up a public MQTT broker by name, connects,
// subscribes to a topic, publishes a reading to the same topic, and checks that the broker
// delivers it back.
#include <stdbool.h>
#include <stdio.h>
#include <string.h>
#include "lwip/apps/mqtt.h"
#include "lwip/dns.h"
#include "pico/cyw43_arch.h"
#include "pico/rand.h"
#include "pico/stdlib.h"

#define WIFI_SSID     "Wokwi-GUEST"         // Wokwi's open access point (no password)
#define WIFI_TIMEOUT  30000                 // ms to wait for the join
#define BROKER_HOST   "test.mosquitto.org"  // a public test broker: anyone can read what you publish
#define BROKER_PORT   1883                  // MQTT over plain TCP, no TLS
#define QOS           1                     // at least once: the broker acknowledges with PUBACK
#define STEP_TIMEOUT  10000                 // ms to wait for each network step

// lwIP calls these from its background interrupt, so they only record what happened.
static volatile bool dns_done, connected, subscribed, published, delivered;
static ip_addr_t broker_ip;
static char topic[64];
static char rx_payload[32];
static size_t rx_len;

static void on_dns(const char *name, const ip_addr_t *ip, void *arg) {
    (void)name; (void)arg;
    if (ip) broker_ip = *ip; else ip_addr_set_zero(&broker_ip);
    dns_done = true;
}

static void on_connect(mqtt_client_t *client, void *arg, mqtt_connection_status_t status) {
    (void)client; (void)arg;
    connected = status == MQTT_CONNECT_ACCEPTED;
}

static void on_subscribed(void *arg, err_t result) {
    (void)arg;
    subscribed = result == ERR_OK;
}

static void on_published(void *arg, err_t result) {
    (void)arg;
    published = result == ERR_OK;                 // QoS 1: the broker's PUBACK arrived
}

static void on_incoming_publish(void *arg, const char *t, u32_t total_len) {
    (void)arg; (void)t; (void)total_len;
    rx_len = 0;                                   // a new message: its data follows
}

static void on_incoming_data(void *arg, const u8_t *data, u16_t len, u8_t flags) {
    (void)arg;
    size_t n = len < sizeof rx_payload - 1 - rx_len ? len : sizeof rx_payload - 1 - rx_len;
    memcpy(rx_payload + rx_len, data, n);
    rx_len += n;
    rx_payload[rx_len] = '\0';
    if (flags & MQTT_DATA_FLAG_LAST) delivered = true;
}

static bool wait_for(volatile bool *flag, uint32_t ms) {
    absolute_time_t end = make_timeout_time_ms(ms);
    while (!*flag) {
        if (time_reached(end)) return false;
        sleep_ms(10);
    }
    return true;
}

static void fail(const char *what) {
    printf("FAILED: %s\n", what);
    while (true) sleep_ms(1000);
}

int main(void) {
    stdio_init_all();
    sleep_ms(100);

    // 1. Wi-Fi: start the CYW43 chip and join the access point as a station.
    if (cyw43_arch_init()) fail("Wi-Fi chip did not start");
    cyw43_arch_enable_sta_mode();
    printf("joining %s ...\n", WIFI_SSID);
    if (cyw43_arch_wifi_connect_timeout_ms(WIFI_SSID, NULL, CYW43_AUTH_OPEN, WIFI_TIMEOUT)) fail("no access point");
    printf("joined: address %s from DHCP\n", ip4addr_ntoa(netif_ip4_addr(netif_list)));

    // 2. DNS: the broker's name to an IP address. Every lwIP call from main() goes between
    //    cyw43_arch_lwip_begin() and _end(), because lwIP also runs in the background interrupt.
    cyw43_arch_lwip_begin();
    err_t e = dns_gethostbyname(BROKER_HOST, &broker_ip, on_dns, NULL);
    cyw43_arch_lwip_end();
    if (e == ERR_OK) dns_done = true;                // already in the cache
    else if (e != ERR_INPROGRESS) fail("DNS request");
    if (!wait_for(&dns_done, STEP_TIMEOUT) || ip_addr_isany(&broker_ip)) fail("DNS lookup");
    printf("dns: %s is %s\n", BROKER_HOST, ipaddr_ntoa(&broker_ip));

    // 3. MQTT: a TCP connection to port 1883 and a CONNECT packet. A random client id and topic
    //    keep this run apart from everyone else using the public broker.
    uint32_t id = get_rand_32();
    char client_id[32];
    snprintf(client_id, sizeof client_id, "embedded-course-%08lx", (unsigned long)id);
    snprintf(topic, sizeof topic, "embedded-course/%08lx/temperature", (unsigned long)id);
    struct mqtt_connect_client_info_t info = { .client_id = client_id, .keep_alive = 60 };
    mqtt_client_t *client = mqtt_client_new();
    if (!client) fail("no memory for the MQTT client");
    mqtt_set_inpub_callback(client, on_incoming_publish, on_incoming_data, NULL);
    cyw43_arch_lwip_begin();
    e = mqtt_client_connect(client, &broker_ip, BROKER_PORT, on_connect, NULL, &info);
    cyw43_arch_lwip_end();
    if (e != ERR_OK || !wait_for(&connected, STEP_TIMEOUT)) fail("MQTT connect");
    printf("mqtt: connected to %s:%d as %s\n", BROKER_HOST, BROKER_PORT, client_id);

    // 4. Subscribe to our own topic, so the broker sends back what we publish.
    cyw43_arch_lwip_begin();
    e = mqtt_subscribe(client, topic, QOS, on_subscribed, NULL);
    cyw43_arch_lwip_end();
    if (e != ERR_OK || !wait_for(&subscribed, STEP_TIMEOUT)) fail("MQTT subscribe");
    printf("mqtt: subscribed to %s\n", topic);

    // 5. Publish one reading at QoS 1, retain off.
    // TODO(learner): publish `reading` to `topic` with mqtt_publish(), at QOS and with retain off,
    // passing on_published as the callback. Call it between cyw43_arch_lwip_begin() and _end(),
    // like the other lwIP calls, and keep its return value in e.
    const char *reading = "21.5";
    e = ERR_OK;
    if (e != ERR_OK || !wait_for(&published, STEP_TIMEOUT)) fail("MQTT publish: nothing published yet");
    printf("mqtt: published \"%s\", broker acknowledged (PUBACK)\n", reading);

    // 6. The broker forwards the message to every subscriber of the topic, including us.
    if (!wait_for(&delivered, STEP_TIMEOUT)) fail("no message back from the broker");
    printf("mqtt: received \"%s\" on %s\n", rx_payload, topic);
    printf(strcmp(rx_payload, reading) == 0 ? "MQTT OK\n" : "FAILED: a different payload came back\n");
    while (true) sleep_ms(1000);
}
