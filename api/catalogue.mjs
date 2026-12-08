import {database,listCatalogue} from '../server/database.mjs';

export default async function catalogue(req,res){
  if(req.method!=='GET'){res.writeHead(405);return res.end();}
  try{
    const products=await listCatalogue(await database());
    res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify(products));
  }catch{
    res.writeHead(503,{'Cache-Control':'no-store'});
    res.end();
  }
}
