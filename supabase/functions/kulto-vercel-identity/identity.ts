// Trust only Vercel's signed team-scoped workload identity, never request JSON claims.
import {createRemoteJWKSet,jwtVerify} from "npm:jose@6.1.3";
const issuer="https://oidc.vercel.com/kulto25";
const jwks=createRemoteJWKSet(new URL(issuer+"/.well-known/jwks"));
export async function verifyWorkload(token:string){
 if(typeof token!=="string"||token.length>8192)throw new Error("Unauthorized");
 const {payload}=await jwtVerify(token,jwks,{issuer,audience:"https://vercel.com/kulto25",algorithms:["RS256"],requiredClaims:["sub","iat","exp","nbf"],maxTokenAge:"1h",clockTolerance:5});
 const env=payload.environment;
 if((env!=="preview"&&env!=="production")||payload.owner_id!=="team_vUhD2wGPEW5EF4plIeNozWIx"||payload.project_id!=="prj_9cFoB7NfcaHB2HTzUbsR6KCQJwvQ"||payload.owner!=="kulto25"||payload.project!=="kulto-store"||payload.sub!=="owner:kulto25:project:kulto-store:environment:"+env)throw new Error("Unauthorized");
 return env;
}
