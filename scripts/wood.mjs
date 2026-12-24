// Copy only clean texels to the public material. No price tag or metadata.
import sharp from 'sharp'
const source='references/materials/woodeco-ps3143bw-store-sample.png'
const {width,height}=await sharp(source).metadata()
if(width!==960||height!==1280)throw Error('Проверьте размер фото WOODECO')
await sharp(source).extract({left:160,top:430,width:514,height:684}).png().toFile('assets/textures/bathroom/woodeco.png')
