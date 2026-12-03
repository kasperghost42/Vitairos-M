// Adaptador de la demostración pública. No realiza solicitudes de red.
const crisisSignal = /suicid|matarme|quitarme la vida|(?:hacerme|harme) da[ñn]o|autolesion|no quiero (?:seguir viviendo|vivir)|me quiero morir/i;

export async function demoChat(path, options) {
  if (path === '/api/chat/config') {
    return Response.json({ label: 'Demostración', ready: true, external: false, voiceReady: false });
  }
  const { messages } = JSON.parse(options.body);
  const crisis = messages.some(item => item.role === 'user' && crisisSignal.test(item.content));
  const reply = crisis
    ? 'Lamento que estés pasando por esto. Si crees que podrías hacerte daño ahora o hay peligro inmediato, llama a los servicios de emergencia de tu localidad. Si puedes, contacta a una persona de confianza y pídele que esté contigo. Para recibir apoyo en este momento, busca atención humana directa.'
    : messages.length === 1
      ? 'Podemos ordenar esta situación en tres partes: qué ocurrió, qué te gustaría entender y qué pregunta llevarías a una próxima conversación con un profesional. ¿Cuál quieres explorar primero?'
      : 'Para continuar la reflexión, prueba escribir una pregunta concreta para tu próxima sesión. ¿Qué parte de la situación te gustaría conversar con un profesional?';
  return Response.json({ reply });
}
