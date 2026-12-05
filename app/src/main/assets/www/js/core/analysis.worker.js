self.MV = {};
importScripts('analysis.js');
onmessage = e => postMessage(MV.analysis.analyzeSamples(e.data.x, e.data.sr));
