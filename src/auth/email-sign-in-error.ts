/** Translate only known service failures; never display raw account or provider details. */
export function emailSignInError(error: unknown): string {
  const value = error && typeof error === 'object' ? error as { code?: unknown; status?: unknown; name?: unknown } : {}
  switch (value.code) {
    case 'over_email_send_rate_limit':
      return 'E-posta gönderim sınırına ulaşıldı. Daha sonra yeniden dene.'
    case 'over_request_rate_limit':
      return 'Çok fazla giriş isteği gönderildi. Bir süre bekledikten sonra yeniden dene.'
    case 'email_address_not_authorized':
      return 'E-posta ile giriş hizmeti henüz tüm adreslere açık değil. Yardım sayfasından destek iste.'
    case 'email_provider_disabled':
    case 'otp_disabled':
      return 'E-posta ile giriş şu anda kullanılamıyor. Yardım sayfasından destek iste.'
    case 'email_address_invalid':
      return 'Geçerli bir e-posta adresi yazın.'
    case 'request_timeout':
      return 'E-posta hizmetinden yanıt alınamadı. Gelen kutunu kontrol et; bağlantı gelmediyse yeniden dene.'
  }
  if (value.status === 429) return 'Çok fazla giriş isteği gönderildi. Bir süre bekledikten sonra yeniden dene.'
  if (typeof value.status === 'number' && value.status >= 500 && value.status < 600) {
    return 'E-posta hizmeti şu anda isteği tamamlayamıyor. Daha sonra yeniden dene; sorun sürerse Yardım sayfasından destek iste.'
  }
  if (value.name === 'AuthRetryableFetchError' && (!value.status || value.status === 0)) {
    return 'E-posta hizmetine bağlanılamadı. İnternet bağlantını ve gelen kutunu kontrol et; bağlantı gelmediyse yeniden dene.'
  }
  return 'İşlem şu anda tamamlanamadı. Lütfen biraz sonra yeniden deneyin.'
}
