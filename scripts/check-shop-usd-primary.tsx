import assert from 'node:assert/strict'
import React from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {NextIntlClientProvider} from 'next-intl'
import {parse} from 'parse5'
require.extensions['.css'] = module => { module.exports = {} }
const GameCard = require('../components/GameCard').default

type Node = {nodeName:string;value?:string;attrs?:{name:string;value:string}[];childNodes?:Node[]}
const text=(node:Node|undefined):string=>node?.nodeName==='#text'?node.value??'':(node?.childNodes??[]).map(text).join('')
function find(node:Node,testId:string):Node|undefined {
  if(node.attrs?.some(a=>a.name==='data-testid'&&a.value===testId))return node
  for(const child of node.childNodes??[]){const match=find(child,testId);if(match)return match}
}
function card(locale:string,primaryCurrency='THB',rate:number|null=0.025) {
  const html=renderToStaticMarkup(<NextIntlClientProvider locale={locale} timeZone="Asia/Bangkok" messages={{Common:{}}}><GameCard name="Synthetic game" buyLabel="Buy" price={800} oldPrice={1000} usdRate={rate} primaryCurrency={primaryCurrency}/></NextIntlClientProvider>)
  const root=parse(html) as unknown as Node
  return {primary:text(find(root,'card-primary-price')),old:text(find(root,'card-old-price')),secondary:text(find(root,'card-secondary-price')).trim()}
}
assert.deepEqual(card('en','USD'),{primary:'$20.00',old:'$25.00',secondary:'/ ฿800'})
assert.equal(card('th').primary,'฿800')
assert.equal(card('en').primary,'฿800','Existing home/default cards retain THB priority')
assert.equal(card('en','USD',null).primary,'THB 800','Missing rate is explicit, not a fabricated USD value')
assert.equal(card('en','USD',0.03).primary,'$24.00','Partner rate remains authoritative')
console.log('PASS real card: Shop USD primary/discount currency, THB secondary, Thai/default compatibility, missing and partner rates')
