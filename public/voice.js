const recordingTypes = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
const maxRecordingTime = 30_000;

export function initVoice({ message, controlsChanged, send }) {
  const byId = (id) => document.getElementById(id);
  const panel = byId('voice-panel');
  const toggle = byId('record-voice');
  const cancel = byId('cancel-voice');
  const label = byId('record-voice-label');
  const privacy = byId('voice-privacy');
  const status = byId('voice-status');
  const supported = Boolean(navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined');
  let active;
  let phase = 'idle';
  let ready = false;
  let locked = false;
  let approved = false;
  let canSend = false;

  function render() {
    toggle.disabled = locked || !ready || !supported
      || !['idle', 'recording'].includes(phase);
    panel.dataset.phase = phase === 'recording' ? 'listening' : phase;
    label.textContent = phase === 'recording' ? (canSend ? 'Detener y enviar' : 'Detener y transcribir') : 'Dictar mensaje';
    cancel.hidden = phase === 'idle';
  }

  function setPhase(value, notice) {
    phase = value;
    status.textContent = notice;
    controlsChanged();
  }

  function release(session) {
    clearTimeout(session.timer);
    session.stream?.getTracks().forEach((track) => track.stop());
    session.stream = undefined;
  }

  function finish(session, notice) {
    if (active !== session) return;
    active = undefined;
    session.controller.abort();
    if (session.recorder?.state === 'recording') session.recorder.stop();
    release(session);
    session.chunks.length = 0;
    setPhase('idle', notice);
  }

  function stop(session) {
    if (active !== session || phase !== 'recording') return;
    if (session.recorder.state !== 'recording') {
      finish(session, 'La grabación se interrumpió. Intenta nuevamente.');
      return;
    }
    setPhase('transcribing', 'Transcribiendo con Groq…');
    session.recorder.stop();
    release(session);
    session.timer = setTimeout(() => finish(session, 'La transcripción no terminó a tiempo. Intenta nuevamente.'), 30000);
  }

  async function transcribe(session) {
    if (active !== session) return;
    try {
      const type = session.recorder.mimeType || session.chunks[0]?.type;
      const audio = new Blob(session.chunks, { type });
      session.chunks = [];
      if (!audio.size) throw new Error('La grabación está vacía. Intenta nuevamente.');
      const response = await fetch('/api/chat/transcription', {
        method: 'POST',
        headers: { 'Content-Type': type, 'X-Audio-Consent': 'true' },
        body: audio,
        signal: session.controller.signal,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo transcribir la grabación.');
      if (active !== session) return;
      message.value = [message.value.trim(), result.text].filter(Boolean).join('\n');
      const tooLong = message.value.length > message.maxLength;
      finish(session, tooLong
        ? 'Transcripción lista. Acorta el mensaje a 800 caracteres antes de enviarlo.'
        : canSend ? 'Enviando el texto al chat…' : 'Texto listo. Autoriza el envío y pulsa Enviar mensaje.');
      if (!tooLong && canSend && !locked) send();
      else message.focus();
    } catch (error) {
      finish(session, error instanceof TypeError ? 'No se pudo conectar con el servidor.' : error.message);
    }
  }

  async function record() {
    if (phase !== 'idle' || toggle.disabled || !approved) return;
    const session = { chunks: [], controller: new AbortController() };
    active = session;
    setPhase('opening', 'Esperando permiso para usar el micrófono…');
    session.timer = setTimeout(() => finish(session, 'El micrófono no inició. Revisa el permiso e intenta nuevamente.'), 12000);
    try {
      session.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (active !== session) return release(session);
      clearTimeout(session.timer);
      const mimeType = recordingTypes.find((type) => MediaRecorder.isTypeSupported(type));
      if (!mimeType) throw new Error('El navegador no ofrece un formato de audio compatible.');
      const recorder = new MediaRecorder(session.stream, { mimeType });
      session.recorder = recorder;
      recorder.addEventListener('dataavailable', (event) => {
        if (active === session && event.data.size) session.chunks.push(event.data);
      });
      recorder.addEventListener('stop', () => {
        // A disconnected microphone can stop recording before the user confirms upload.
        if (phase === 'transcribing') void transcribe(session);
        else finish(session, 'La grabación se interrumpió. Intenta nuevamente.');
      });
      recorder.addEventListener('error', () => finish(session, 'No se pudo grabar el audio.'));
      recorder.start();
      session.timer = setTimeout(() => finish(session, 'La grabación alcanzó 30 segundos y se descartó. Intenta con un mensaje más breve.'), maxRecordingTime);
      setPhase('recording', 'Grabando. Usa el botón para detener y transcribir. Máximo 30 segundos.');
      toggle.focus();
    } catch (error) {
      const notice = error.name === 'NotAllowedError' ? 'No se concedió permiso para usar el micrófono.'
        : error.name === 'NotFoundError' ? 'No se encontró un micrófono.'
          : 'No se pudo iniciar la grabación en este navegador.';
      finish(session, notice);
    }
  }

  byId('voice-privacy-accept').addEventListener('click', () => {
    approved = true;
    privacy.close();
    void record();
  });
  toggle.addEventListener('click', () => {
    if (phase === 'recording') stop(active);
    else if (!approved) privacy.showModal();
    else void record();
  });
  cancel.addEventListener('click', () => {
    if (active) finish(active, 'Grabación o transcripción cancelada.');
    toggle.focus();
  });

  return {
    get busy() { return phase !== 'idle'; },
    setup(available, signInRequired) {
      ready = available;
      status.textContent = signInRequired ? 'Inicia sesión con ChatGPT para usar el dictado.'
        : !ready ? 'La transcripción con Groq no está configurada.'
        : !supported ? 'El micrófono no está disponible en este navegador.'
          : 'El audio se envía a Groq solo al confirmar la transcripción.';
      render();
    },
    lock(value, allowedToSend) {
      locked = value;
      canSend = allowedToSend;
      render();
    },
    cancel() {
      if (active) finish(active, 'Grabación o transcripción cancelada.');
    },
  };
}
