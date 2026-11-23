import { publicAsset } from '../config/site';

/** Original Marcom campaign artwork, shared by the actual course screens. */
export function CampaignImage({ name, className = '', alt = '' }: { name: string; className?: string; alt?: string }) {
  return <img className={`campaign-image ${className}`.trim()} src={publicAsset(`campaign/${name}.${name === 'creativityBolt' || name === 'blueAsterisk' ? 'svg' : 'webp'}`)} alt={alt} aria-hidden={alt ? undefined : true} draggable={false} />;
}

export function CertificateSticker({ className = '' }: { className?: string }) {
  return <div className={`certificate-sticker ${className}`.trim()} role="img" aria-label="Ücretsiz sertifika">
    <CampaignImage name="sticker" /><strong><span className="sticker-free">ücretsiz</span><span className="sticker-certificate">sertifika</span></strong>
  </div>;
}

const unitArtwork = ['book', 'creativityBolt', 'blueAsterisk', 'blueArrow', 'people', 'crownMint'] as const;

/** Keep unit symbols and their orientation consistent across every course view. */
export function UnitArtwork({ unit, className = '' }: { unit: number; className?: string }) {
  const name = unitArtwork[unit - 1];
  if (!name) return null;
  const treatment = unit === 4 ? 'unit-symbol-growth' : unit === 1 || unit === 5 ? 'unit-symbol-monochrome' : '';
  return <CampaignImage name={name} className={`${className} ${treatment}`.trim()} />;
}
