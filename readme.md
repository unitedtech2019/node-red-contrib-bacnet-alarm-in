How to use it in your flow

Drag BACnet Alarm In

Create/select BACnet Connection

Wire to debug node (set Debug to “complete msg object”)

Trigger an alarm on your BACnet device

You’ll receive:

msg.payload = decoded event notification payload

msg.bacnet.confirmed = true/false

msg.bacnet.sender = sender address info