// Takes the sound out of a video and encodes it as MP3, off the main thread. The video is read
// from disk piece by piece, so its size does not matter; only the finished MP3 is held in memory.
import { registerMp3Encoder } from '@mediabunny/mp3-encoder'
import { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp3OutputFormat, Output } from 'mediabunny'

const SAMPLE_RATE = 44100
const BITRATE = 64_000

registerMp3Encoder()

async function convert(file: File) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  if (!(await input.canRead())) {
    throw new Error('This video format can’t be read. Use an MP4, MOV, MKV or WebM video.')
  }
  const track = await input.getPrimaryAudioTrack()
  if (!track) throw new Error('This video has no sound.')
  if (!(await track.canDecode())) {
    throw new Error('This browser can’t read the sound in this video. Try an up-to-date Chrome or Edge.')
  }

  const target = new BufferTarget()
  const conversion = await Conversion.init({
    input,
    output: new Output({ format: new Mp3OutputFormat(), target }),
    tracks: 'primary',
    video: { discard: true },
    audio: { codec: 'mp3', numberOfChannels: 1, sampleRate: SAMPLE_RATE, bitrate: BITRATE },
    // Phones write the place and device into a video; none of that belongs in a public file.
    tags: {},
  })
  if (!conversion.isValid) throw new Error('The sound in this video could not be converted.')

  let last = -1
  conversion.onProgress = (progress) => {
    const percent = Math.floor(progress * 100)
    if (percent !== last) self.postMessage({ progress })
    last = percent
  }
  await conversion.execute()
  if (!target.buffer?.byteLength) throw new Error('MP3 conversion produced an empty file.')
  return new Blob([target.buffer], { type: 'audio/mpeg' })
}

self.onmessage = async (event: MessageEvent<File>) => {
  try {
    self.postMessage({ done: await convert(event.data) })
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : 'The video could not be converted.' })
  }
}
