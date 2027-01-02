import test from 'node:test';
import assert from 'node:assert/strict';
import { hasSameOutcomeWording } from '../agents/market-data.mjs';
const primary={question:'Will Georgia win the College Football Playoff National Championship?',outcomeLabel:'Georgia'};
const candidate=(question,outcomeLabel='Georgia')=>({found:true,question,outcomeLabel});
test('rejects reaching vs winning a championship',()=>assert.equal(hasSameOutcomeWording(primary,candidate('Will Georgia make the College Football Playoff National Championship Game?')),false));
test('rejects two different movie subjects',()=>assert.equal(hasSameOutcomeWording({question:'Pendulum Rotten Tomatoes score?',outcomeLabel:'82+'},candidate('Will Artificial score at least 82 on the Rotten Tomatoes Tomatometer?','82+')),false));
test('accepts identical wording and label after case/punctuation normalization',()=>assert.equal(hasSameOutcomeWording(primary,candidate(primary.question.toUpperCase().slice(0,-1),'georgia')),true));
test('rejects missing or differing outcome labels and dates',()=>{assert.equal(hasSameOutcomeWording(primary,candidate(primary.question,'Notre Dame')),false);assert.equal(hasSameOutcomeWording(primary,{}),false);assert.equal(hasSameOutcomeWording(primary,candidate(primary.question+' by January 11')),false)});
