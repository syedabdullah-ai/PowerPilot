// A worker can hang while downloading Python packages or fail to initialize.
// Terminate the failed worker and reject its requests; never replay a mutation.
// A replacement worker starts from the last committed workspace on the next request.
export function createWorkerTransport({makeWorker, startupTimeout=150000, requestTimeout=45000, setTimer=setTimeout, clearTimer=clearTimeout}) {
  let worker=null, ready=false, nextId=0;
  const pending=new Map();

  function stop(current, error) {
    if(current!==worker)return;
    worker=null;
    ready=false;
    current.terminate();
    for(const item of pending.values()) {
      clearTimer(item.timer);
      item.reject(error);
    }
    pending.clear();
  }

  function start() {
    const current=makeWorker();
    worker=current;
    current.onmessage=({data})=>{
      if(current!==worker)return;
      const item=pending.get(data?.id);
      if(!item)return;
      if(data.fatal) {
        stop(current, Error(data.error || "Python engine failed to start. Retry when connected."));
        return;
      }
      pending.delete(data.id);
      clearTimer(item.timer);
      ready=true;
      if(data.error)item.reject(Error(data.error));
      else item.resolve(data);
    };
    current.onerror=error=>{
      error.preventDefault?.();
      stop(current, Error(error.message || "Python engine stopped unexpectedly. Please retry."));
    };
    current.onmessageerror=()=>{
      stop(current, Error("Could not read the Python result. Please retry."));
    };
    return current;
  }

  return {
    request(payload, {longRunning=false}={}){
      return new Promise((resolve,reject)=>{
        const current=worker||start();
        const id=++nextId;
        const timer=setTimer(()=>{
          stop(current, Error(ready && !longRunning
            ? "Python calculation timed out. This request was not saved; please retry."
            : "Python engine or forecasting dependencies took too long to download. Check your connection and retry."));
        }, ready && !longRunning ? requestTimeout : startupTimeout);
        pending.set(id,{resolve,reject,timer});
        try { current.postMessage({...payload,id}); }
        catch(error) { stop(current, Error(error.message || "Could not start Python request. Please retry.")); }
      });
    },
  };
}

// A read can be abandoned safely; no transaction or mutation is retried here.
export async function withReadTimeout(promise, timeout=25000) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_,reject) => {
        timer=setTimeout(()=>reject(Error("Could not reach the cloud workspace. Check your connection and retry.")),timeout);
      }),
    ]);
  } finally { clearTimeout(timer); }
}
