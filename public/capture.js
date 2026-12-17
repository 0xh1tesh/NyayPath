// Transfer mono samples without storing a recording or compressing speech.
class Capture extends AudioWorkletProcessor {
  process(inputs) {
    const frame = inputs[0]?.[0];
    if (frame) this.port.postMessage(frame);
    return true;
  }
}
registerProcessor("nyaypath-capture", Capture);
