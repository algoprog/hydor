// Images, drawings, videos and audio made through OpenRouter, in the conversation (generate_image, make_svg,
// generate_video, generate_audio; and videos edit_video edited, sounds edit_audio edited), and Settings → Images, video and audio (the models, and the one that writes
// captions of what you keep).
import { ImageIcon } from 'lucide-react';
import type { WebFeature } from '../registry';
import { GeneratedAudio } from './GeneratedAudio';
import { PICTURES } from './GeneratedImages';
import { GeneratedVideos } from './GeneratedVideos';
import { ImagesSettings } from './ImagesSettings';
import { EditedVideo } from '../mediaedit/video/EditedVideo';
import { EditedSound } from '../mediaedit/audio/EditedSound';

export const imagesFeature: WebFeature = {
  id: 'images',
  toolViews: {
    generate_image: PICTURES,
    make_svg: PICTURES,
    make_plot: PICTURES,
    remove_background: PICTURES,
    erase_from_image: PICTURES,
    upscale_image: PICTURES,
    edit_image: PICTURES,
    find_photos: PICTURES,
    generate_video: { place: 'answer', Row: GeneratedVideos },
    generate_audio: { place: 'answer', Row: GeneratedAudio },
    edit_video: { place: 'answer', Row: EditedVideo },
    edit_audio: { place: 'answer', Row: EditedSound },
  },
  settings: [
    {
      id: 'images',
      label: 'Images, video and audio',
      icon: ImageIcon,
      sub: 'Pictures, videos, music and voices agents make for you through OpenRouter, and who writes their captions',
      Body: ImagesSettings,
    },
  ],
};
