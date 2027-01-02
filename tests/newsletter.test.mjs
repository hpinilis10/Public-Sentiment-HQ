import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { toGutenbergBlocks } from '../agents/wordpress-publisher/handler.js';
import { auditReport } from '../scripts/check-published-seo.mjs';
import { buildSubscribePage, buildHomepage, buildArticlePage } from '../scripts/deploy-flow-preview.mjs';

const post={id:123,slug:'example-market',link:'https://publicsentiment.news/2027/01/02/example-market/',title:'Example market',date:'2027-01-02T00:00:00',category:'Sports',excerpt:'Sample report',content:'<p>Verified article.</p>',author:'Desk',readTime:'2 min read'};
const market={eventTitle:'Example market',outcomeLabel:'Example team',platform:'Kalshi',category:'Sports',postId:123,postSlug:post.slug,postUrl:post.link,postTitle:post.title,yesProb:0.55,delta24hPts:6};
const seed={dateLabel:'Saturday, Jan 2, 2027',dateET:'2027-01-02',activeTrackedCount:1,totalScanned:1,posts:[post],markets:[market],allMarkets:[market],historicalMarkets:[],dashboardRows:[market]};

test('signup page represents the offer honestly and links to the canonical route', ()=>{
  for(const html of [buildSubscribePage(seed),buildHomepage(seed),buildArticlePage(seed)]){
    assert.doesNotMatch(html,/href="\/new-page\//);
    assert.match(html,/<form hidden[^>]*flow-nl-form/);
    assert.match(html,/wp:jetpack\/subscriptions/);
  }
  const html=buildSubscribePage(seed);
  assert.match(html,/Sample briefing/);
  assert.match(html,/Kalshi · 55% \(\+6 pts\)/);
  assert.doesNotMatch(html,/sub-beat|Live Issue Preview · #|Daily 6:00 AM ET/);
  assert.match(html,/not polls or guarantees/);
});

function simulate(fields, rawAction='https://wordpress.com/email-subscriptions'){
  const html=buildSubscribePage(seed);
  const source=html.slice(html.indexOf('  function wireJetpackForms(){'),html.indexOf("  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wireJetpackForms);"));
  let hiddenNames=[],handlers=[],events=[];
  const form={id:'subscribe-form',hidden:true,setAttribute(k,v){this[k]=v},querySelector(){return null},appendChild(i){hiddenNames.push(i.name)},addEventListener(name,fn){handlers.push(fn)}};
  const native={hidden:false,querySelector(){return {getAttribute(){return rawAction},querySelectorAll(){return fields.map(name=>({name,value:'test',cloneNode(){return {name,removeAttribute(){}}}}))}}},insertAdjacentHTML(){}};
  const document={getElementById(){return native},querySelectorAll(){return [form]}};
  const window={location:{href:'https://publicsentiment.news/subscribe/'},gtag(...args){events.push(args)}};
  vm.runInNewContext(source+'\nwireJetpackForms();',{document,window,URL,PAGE_TYPE:'subscribe'});
  return {form,native,hiddenNames,handlers,events};
}
test('custom signup appears only for a verified Jetpack form; attempt event carries no email',()=>{
  const ready=simulate(['action','blog_id','_wpnonce','source']);
  assert.equal(ready.form.hidden,false);
  assert.equal(ready.native.hidden,true);
  assert.deepEqual(ready.hiddenNames,['action','blog_id','_wpnonce','source']);
  ready.handlers[0]();
  assert.equal(ready.events[0][1],'newsletter_signup_attempt');
  assert.equal(ready.events[0][2].signup_placement,'subscribe-form');
  assert.equal(Object.keys(ready.events[0][2]).length,1);
  for(const blocked of [simulate(['action']),simulate(['action','blog_id','_wpnonce'],'https://invalid.example/collect')]){
    assert.equal(blocked.form.hidden,true);
    assert.equal(blocked.native.hidden,false);
  }
});

test('native posts include a single separate subscription callout',()=>{
  const blocks=toGutenbergBlocks({body:'The lead story.\n\nThe next development.'});
  assert.match(blocks,/The Morning Sentiment/);
  assert.equal((blocks.match(/https:\/\/publicsentiment\.news\/subscribe\//g)||[]).length,1);
  assert.match(blocks,/The lead story/);
});
test('rate-limited public pages flag unverified SEO, not fictional missing fields',async()=>{
  const result=await auditReport({results:[{wpStatus:'publish',postId:1,postUrl:post.link}]},{fetchImpl:async url=>{
    if(url.endsWith('robots.txt'))return new Response('User-agent: *\nDisallow:');
    if(url.endsWith('.xml'))return new Response('<urlset><url><loc>'+post.link+'</loc></url></urlset>');
    return new Response('Slow down',{status:429});
  }});
  assert.match(result.articles[0].issues.join(' '),/429; on-page SEO could not be verified/);
  assert.doesNotMatch(result.articles[0].issues.join(' '),/Missing meta description|No article structured data/);
  assert.doesNotMatch(result.utilityPages[0].issues.join(' '),/still indexable/);
});
