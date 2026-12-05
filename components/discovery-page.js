'use client'
import { usePublicLocale } from '../hooks/use-public-locale'
import { MarketingNavigation } from './marketing-navigation'
import { SiteFooter } from './site-footer'
import { DiscoverySearch } from './discovery-search'
import { HOME_DISCOVERY_COPY } from '../lib/discovery/home.mjs'

export function DiscoveryPage({ initialLocale = 'bg', identity = {}, preview = false, cataloguePreview = false, enabled = true, accountDeleted = false, locationProvider, home = false, directoryData, previewSearchEndpoint, winterDecor }) {
  const { locale, setLocale } = usePublicLocale(initialLocale, true)
  const decor = home ? winterDecor : null
  return <main className={`marketing-page platform-home discovery-page${home ? ' customer-home quick-choice' : ''}${decor ? ` ${decor.pageClass}` : ''}`}>{decor?.definitions}<a className="skip-link" href="#ai-query">{locale === 'en' ? 'Skip to search' : 'Към търсенето'}</a><MarketingNavigation locale={locale} setLocale={setLocale} homeDiscovery={home} decoration={decor?.header}/>{accountDeleted && <p className="account-deleted-notice" role="status">{locale === 'en' ? 'Your account has been deleted. You have been signed out.' : 'Акаунтът е изтрит. Излезе от профила си.'}</p>}{enabled ? <DiscoverySearch locale={locale} preview={preview} cataloguePreview={cataloguePreview} locationProvider={locationProvider} home={home} directoryData={directoryData} previewSearchEndpoint={previewSearchEndpoint} heroDecoration={decor?.hero} dividerDecoration={decor?.divider}/> : <section className="discovery-search"><h1>{HOME_DISCOVERY_COPY[locale].title}</h1><p className="discovery-notice" role="status">{locale === 'en' ? 'Search is temporarily unavailable. Please try again later.' : 'Търсенето временно не е достъпно. Моля, опитай по-късно.'}</p></section>}{decor?.footer}<SiteFooter locale={locale} identity={identity} compact={home}/></main>
}
