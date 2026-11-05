/** Original Marcom campaign artwork, shared by the actual course screens. */
export function CampaignImage({ name, className = '', alt = '' }: { name: string; className?: string; alt?: string }) {
  return <img className={`campaign-image ${className}`.trim()} src={`/campaign/${name}.webp`} alt={alt} aria-hidden={alt ? undefined : true} draggable={false} />;
}

export function CertificateSticker({ className = '' }: { className?: string }) {
  return <div className={`certificate-sticker ${className}`.trim()} role="img" aria-label="Ücretsiz sertifika">
    <CampaignImage name="sticker" /><strong>ücretsiz<span>sertifika</span></strong>
  </div>;
}

export const unitArtwork = ['book', 'starViolet', 'blueAsterisk', 'blueArrow', 'people', 'crownMint'] as const;
