// El óvalo del taller para la invitación descargable (src/lib/invitacion.ts):
// la imagen del logo (taller.logo.image, en src/assets/img) compilada a un
// PNG de 300 px de ancho, y su URL para dibujarla en el canvas. Si el logo
// es texto (sin imagen), null: el cartel va sin óvalo.
import { getImage } from 'astro:assets';
import { taller } from '../config/site';
import { resolveImage } from '../utils/resolveImage';

export async function logoParaInvitacion(): Promise<string | null> {
  const src = resolveImage(taller.logo.image, 'invitación');
  if (!src) return null;
  const img = await getImage({ src, width: 300, format: 'png' });
  return img.src;
}
