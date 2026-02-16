"use strict";

module.exports = function (RED) {
  const Bacnet = require("bacstack");

  // Config node owns the bacstack client instance
  function BacnetConnectionNode(config) {
    RED.nodes.createNode(this, config);
    const node = this;

    node.name = config.name;
    node.port = Number(config.port || 47808);
    node.iface = (config.interface || "").trim();
    node.broadcastAddress = (config.broadcastAddress || "255.255.255.255").trim();
    node.apduTimeout = Number(config.apduTimeout || 3000);

    try {
      node.client = new Bacnet({
        port: node.port,
        interface: node.iface || undefined,
        broadcastAddress: node.broadcastAddress || undefined,
        apduTimeout: node.apduTimeout
      });

      node.client.on("error", (err) => {
        node.warn(`BACnet error: ${err && err.message ? err.message : err}`);
      });
    } catch (e) {
      node.error(`Failed to start BACnet client: ${e.message || e}`);
    }

    node.on("close", (done) => {
      try {
        if (node.client) node.client.close();
      } catch (e) {}
      done();
    });
  }

  RED.nodes.registerType("bacnet-connection", BacnetConnectionNode);

  // Alarm/event receiver
  function BacnetAlarmInNode(config) {
    RED.nodes.createNode(this, config);
    const node = this;

    node.name = config.name;
    node.autoAck = config.autoAck !== false; // default true
    node.connection = RED.nodes.getNode(config.connection);

    if (!node.connection || !node.connection.client) {
      node.status({ fill: "red", shape: "ring", text: "no connection" });
      node.error("BACnet Connection not configured or failed to start.");
      return;
    }

    const client = node.connection.client;
    node.status({ fill: "green", shape: "dot", text: "listening" });

    // Both confirmed + unconfirmed event notifications arrive on 'eventNotify'
    const onEventNotify = (content) => {
      try {
        const header = content && content.header ? content.header : {};
        const confirmed = !!header.expectingReply;

        // Auto-ACK confirmed notifications so devices stop retrying
        if (confirmed && node.autoAck) {
          try {
            client.simpleAckResponse(header.sender, content.service, content.invokeId);
          } catch (ackErr) {
            node.warn(`Auto-ACK failed: ${ackErr && ackErr.message ? ackErr.message : ackErr}`);
          }
        }

        node.send({
          topic: "bacnet/alarm",
          payload: content.payload,
          bacnet: {
            confirmed,
            service: content.service,
            invokeId: content.invokeId,
            sender: header.sender,
            header
          },
          _raw: content
        });
      } catch (e) {
        node.error(e);
      }
    };

    client.on("eventNotify", onEventNotify);

    node.on("close", (done) => {
      try {
        client.removeListener("eventNotify", onEventNotify);
      } catch (e) {}
      done();
    });
  }

  RED.nodes.registerType("bacnet-alarm-in", BacnetAlarmInNode);
};
