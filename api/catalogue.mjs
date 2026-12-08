import {database} from '../server/database.mjs';

export default async function catalogue(req,res){
  if(req.method!=='GET'){res.writeHead(405);return res.end();}
  try{
    const products=await (await database()).collection('products').find({},{projection:{_id:0}}).sort({position:1}).toArray();
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'public, max-age=60'});
    res.end(JSON.stringify(products));
  }catch{
    res.writeHead(503,{'Cache-Control':'no-store'});
    res.end();
  }
}
