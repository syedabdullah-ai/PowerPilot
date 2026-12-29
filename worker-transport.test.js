import test from "node:test";
import assert from "node:assert/strict";
import {createWorkerTransport, withReadTimeout} from "./worker-transport.js";

function setup() {
  let workers=[], timers=new Map(), timerId=0;
  const transport=createWorkerTransport({
    makeWorker(){
      const w={messages:[],terminated:false,postMessage(d){this.messages.push(d);},terminate(){this.terminated=true;}};
      workers.push(w);return w;
    },
    startupTimeout:150000,requestTimeout:45000,
    setTimer(fn,delay){timers.set(++timerId,{fn,delay});return timerId;},
    clearTimer(id){timers.delete(id);}
  });
  const send=(w,data)=>w.onmessage({data:{id:w.messages.at(-1).id,...data}});
  const expire=()=>Array.from(timers.values())[0].fn();
  return {transport,workers,timers,send,expire};
}
test("failed initialization rejects and next explicit request creates a fresh worker",async()=>{
  const {transport,workers,send}=setup();
  const first=transport.request({url:"/api/demo"});
  send(workers[0],{fatal:true,error:"download failed"});
  await assert.rejects(first,/download failed/);
  assert.equal(workers[0].terminated,true);
  const retry=transport.request({url:"/api/demo"});
  assert.equal(workers.length,2);
  send(workers[1],{result:{ok:true}});
  assert.deepEqual((await retry).result,{ok:true});
});
test("hung startup stops worker, rejects pending requests and ignores stale responses",async()=>{
  const {transport,workers,send,expire,timers}=setup();
  const first=transport.request({url:"/api/demo",snapshot:"old"});
  assert.equal([...timers.values()][0].delay,150000);
  expire();
  await assert.rejects(first,/too long/);
  assert.equal(workers[0].terminated,true);
  assert.equal(timers.size,0);
  const retry=transport.request({url:"/api/demo",snapshot:"old"});
  send(workers[0],{result:{stale:true},snapshot:"stale"});
  send(workers[1],{result:{fresh:true}});
  assert.deepEqual((await retry).result,{fresh:true});
});
test("calculation errors keep initialized worker, timed out mutation is not retried",async()=>{
  const {transport,workers,send,expire,timers}=setup();
  const invalid=transport.request({url:"/api/demo",body:{action:"save"}});
  send(workers[0],{error:"invalid field"});
  await assert.rejects(invalid,/invalid field/);
  const write=transport.request({url:"/api/demo",body:{action:"save"},snapshot:"previous"});
  assert.equal(workers.length,1);
  assert.equal([...timers.values()][0].delay,45000);
  expire();
  await assert.rejects(write,/not saved/);
  assert.equal(workers[0].messages.length,2);
  assert.equal(workers.length,1);
  const read=transport.request({url:"/api/demo",snapshot:"previous"});
  assert.equal(workers[1].messages[0].snapshot,"previous");
  send(workers[1],{result:{ok:true}});
  await read;
});
test("worker crash and unreadable message release queue for a later request",async()=>{
  const {transport,workers,send}=setup();
  const first=transport.request({url:"/api/demo"});
  workers[0].onerror({message:"crashed"});
  await assert.rejects(first,/crashed/);
  const next=transport.request({url:"/api/demo"});
  workers[1].onmessageerror();
  await assert.rejects(next,/Could not read/);
  const final=transport.request({url:"/api/demo"});
  send(workers[2],{result:{ok:true}});
  await final;
});
test("cloud read timeout rejects without automatically rerunning", async()=>{
  const pending = withReadTimeout(new Promise(()=>{}),10);
  await assert.rejects(pending,/Could not reach the cloud workspace/);
  assert.equal(await withReadTimeout(Promise.resolve("snapshot"),50),"snapshot");
});
test("first forecast request can await extra dependencies safely",async()=>{
  const {transport,workers,send,timers}=setup();
  const initial=transport.request({url:"/api/demo?include_forecast=0"});
  send(workers[0],{result:{ok:true}});
  await initial;
  const forecast=transport.request({url:"/api/demo?include_forecast=1"},{longRunning:true});
  assert.equal([...timers.values()][0].delay,150000);
  send(workers[0],{result:{forecast:true}});
  assert.equal((await forecast).result.forecast,true);
});
