import test from 'node:test';
import assert from 'node:assert/strict';
import { hasSameOutcomeWording, isComparableMarketCandidate } from '../agents/market-data.mjs';
const primary={question:'Will Georgia win the College Football Playoff National Championship?',outcomeLabel:'Georgia'};
const candidate=(question,outcomeLabel='Georgia')=>({found:true,question,outcomeLabel});
test('rejects reaching vs winning a championship',()=>assert.equal(hasSameOutcomeWording(primary,candidate('Will Georgia make the College Football Playoff National Championship Game?')),false));
test('rejects two different movie subjects',()=>assert.equal(hasSameOutcomeWording({question:'Pendulum Rotten Tomatoes score?',outcomeLabel:'82+'},candidate('Will Artificial score at least 82 on the Rotten Tomatoes Tomatometer?','82+')),false));
test('accepts identical wording and label after case/punctuation normalization',()=>assert.equal(hasSameOutcomeWording(primary,candidate(primary.question.toUpperCase().slice(0,-1),'georgia')),true));
test('rejects missing or differing outcome labels and dates',()=>{assert.equal(hasSameOutcomeWording(primary,candidate(primary.question,'Notre Dame')),false);assert.equal(hasSameOutcomeWording(primary,{}),false);assert.equal(hasSameOutcomeWording(primary,candidate(primary.question+' by January 11')),false)});

const base = {platform:'Kalshi',question:'Will Pendulum score at least 82?',outcomeLabel:'82+',endDate:'2027-01-10T20:00:00Z',yesProb:.61};
const peer = {...base,platform:'Polymarket',yesProb:.64};
test('scanner admits same wording, end day and valid venue prices only',()=>assert.equal(isComparableMarketCandidate(base,peer),true));
test('scanner rejects different deadline or missing deadline',()=>{assert.equal(isComparableMarketCandidate(base,{...peer,endDate:'2027-01-11T00:00:01Z'}),false);assert.equal(isComparableMarketCandidate(base,{...peer,endDate:null}),false)});
test('preserve outcome threshold signs and decimal points',()=>{assert.equal(isComparableMarketCandidate(base,{...peer,outcomeLabel:'82-'}),false);assert.equal(isComparableMarketCandidate({...base,question:'Will inflation be 2.5?'},{...peer,question:'Will inflation be 25?'}),false)});
test('scanner rejects same venue and invalid prices',()=>{assert.equal(isComparableMarketCandidate(base,base),false);assert.equal(isComparableMarketCandidate(base,{...peer,yesProb:1.1}),false)});
