// A viewer supplies its last confirmed revision on connection and each heartbeat.
export function socket(request,env){
 const pair=new WebSocketPair();const [client,server]=Object.values(pair);server.accept();
 let busy=false;server.addEventListener('message',async event=>{
 if(busy)return;busy=true;try{const since=Number(event.data);if(!Number.isSafeInteger(since))return;
 const url=new URL(request.url);url.pathname='/api/state';url.searchParams.set('since',since);const r=await handle(new Request(url,{headers:request.headers}),env);
 if(r.status===200)server.send(await r.text());else if(r.status===304)server.send('304');else server.close(1011,'Connection unavailable');
 }catch{server.close(1011,'Reconnect')}finally{busy=false}});
 return new Response(null,{status:101,webSocket:client});
}
