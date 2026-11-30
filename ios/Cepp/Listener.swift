import AVFoundation
import Speech

/// Tap to start; a pause (or a second tap) stops and translates.
@Observable
final class Listener {
    private(set) var language: String?
    @ObservationIgnored private let engine = AVAudioEngine()
    @ObservationIgnored private var request: SFSpeechAudioBufferRecognitionRequest?
    @ObservationIgnored private var task: SFSpeechRecognitionTask?
    @ObservationIgnored private var done: (() -> Void)?
    @ObservationIgnored private var silence: DispatchWorkItem?

    func toggle(_ code: String, names: [String], heard: @escaping (String) -> Void, done: @escaping () -> Void) {
        if language != nil {
            finish()
            return
        }
        SFSpeechRecognizer.requestAuthorization { status in
            AVAudioApplication.requestRecordPermission { allowed in
                DispatchQueue.main.async {
                    guard status == .authorized, allowed else { return }
                    self.start(code, names, heard, done)
                }
            }
        }
    }

    private func finish() {
        let send = done
        stop()
        send?()
    }

    private func start(_ code: String, _ names: [String], _ heard: @escaping (String) -> Void, _ done: @escaping () -> Void) {
        guard language == nil, let recognizer = SFSpeechRecognizer(locale: Locale(identifier: code)), recognizer.isAvailable else { return }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .measurement, options: [.duckOthers, .defaultToSpeaker])
            try session.setActive(true)
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0 else { return }
            let request = SFSpeechAudioBufferRecognitionRequest()
            request.contextualStrings = names
            input.removeTap(onBus: 0)
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in request.append(buffer) }
            engine.prepare()
            try engine.start()
            self.request = request
            self.done = done
            language = code
            task = recognizer.recognitionTask(with: request) { result, _ in
                guard let result else { return }
                DispatchQueue.main.async {
                    // a late result from a stopped turn must not touch the next one
                    guard self.request === request else { return }
                    heard(result.bestTranscription.formattedString)
                    self.silence?.cancel()
                    if result.isFinal { return self.finish() }
                    let wait = DispatchWorkItem { [weak self] in self?.finish() }
                    self.silence = wait
                    DispatchQueue.main.asyncAfter(deadline: .now() + 1.8, execute: wait)
                }
            }
        } catch {
            stop()
        }
    }

    func stop() {
        silence?.cancel()
        silence = nil
        engine.stop()
        engine.inputNode.removeTap(onBus: 0)
        request?.endAudio()
        task?.cancel()
        request = nil
        task = nil
        done = nil
        language = nil
    }
}
