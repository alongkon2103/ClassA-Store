"use client"
import {useRouter} from '@/i18n/routing'
import BundleStorefrontView from '@/components/bundles/BundleStorefrontView'
import type {StoreBundle} from '@/lib/bundleCatalog'
import {useMembershipArrival} from '@/components/bundles/useMembershipArrival'
export default function BundleStorefront({bundles,locale,usdRate,showAgency}:{bundles:StoreBundle[];locale:string;usdRate?:number;showAgency?:boolean}){
 const router=useRouter()
 const highlightMembership=useMembershipArrival()
 return <BundleStorefrontView bundles={bundles} locale={locale} usdRate={usdRate} highlightMembership={highlightMembership} showAgency={showAgency} onJoin={()=>router.push('/bundles/checkout?from=store')}/>
}
