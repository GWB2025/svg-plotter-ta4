(function(root){
  'use strict';
  // Canvas PNG encoders may write a default 96 ppi density. Preserve the pixels
  // and supply the physical scale used to size the sheet.
  async function printDensity(blob,ppi=300){
    const data=new Uint8Array(await blob.arrayBuffer()),v=new DataView(data.buffer);
    const chunk=new Uint8Array(21),out=new DataView(chunk.buffer),ppm=Math.round(ppi/.0254);
    out.setUint32(0,9);chunk.set([112,72,89,115],4);out.setUint32(8,ppm);out.setUint32(12,ppm);chunk[16]=1;
    let crc=0xffffffff;
    for(const byte of chunk.subarray(4,17)){
      crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
    }
    out.setUint32(17,(crc^0xffffffff)>>>0);
    let start=33,skip=0;
    for(let i=8;i+12<=data.length;){
      const size=v.getUint32(i),type=v.getUint32(i+4);
      if(type===0x70485973){start=i;skip=size+12;break;}
      if(type===0x49444154)break;
      i+=size+12;
    }
    return new Blob([blob.slice(0,start),chunk,blob.slice(start+skip)],{type:'image/png'});
  }
  if(typeof module==='object')module.exports={printDensity};else root.EditionExport={printDensity};
})(globalThis);
