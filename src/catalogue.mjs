export const products = [
 {id:'atta',name:'Stoneground Whole Wheat Atta',category:'Flours',price:68,old:74,unit:'1 kg',image:'/pantry/atta.jpg',note:'Freshly milled for soft, fragrant rotis',tags:['Bestseller','Wholegrain']},
 {id:'besan',name:'Roasted Chana Besan',category:'Flours',price:92,unit:'500 g',image:'/pantry/besan.jpg',note:'Fine, nutty and naturally aromatic',tags:['Kitchen staple']},
 {id:'mustard',name:'Kacchi Ghani Mustard Oil',category:'Oils',price:178,unit:'1 L',image:'/pantry/mustard.jpg',note:'Cold-pressed in small batches',tags:['Cold pressed']},
 {id:'groundnut',name:'Wood-Pressed Groundnut Oil',category:'Oils',price:215,unit:'1 L',image:'/pantry/groundnut.jpg',note:'Warm, rounded flavour for everyday cooking',tags:['Small batch']},
 {id:'multigrain',name:'Daily Multigrain Atta',category:'Flours',price:95,unit:'1 kg',image:'/pantry/multigrain.jpg',note:'A balanced blend for daily meals',tags:['Wholegrain']},
 {id:'ragi',name:'Ragi Flour',category:'Flours',price:82,unit:'500 g',image:'/pantry/ragi.jpg',note:'Naturally earthy, finely milled',tags:['Stoneground']}
];

export function packPrice(product, variant) {
  if (variant === product.unit) return product.price;
  if (variant === (product.category === 'Oils' ? '2 L' : '5 kg')) return Math.round(product.price * 3.6);
  throw new Error('Unknown pack size');
}
