import test from "node:test";
import assert from "node:assert/strict";
import {validateContact} from "../src/server-routes/private-contact.js";
const ticket={name:" Test ",email:" A@EXAMPLE.INVALID ",subject:"Consulta general",message:"Hola"};
test("contact ignores client-supplied recipient, HTML, and administrative fields",()=>{
 assert.deepEqual(validateContact({...ticket,to:"other@example.invalid",html:"<script>",status:"resuelto"}),{name:"Test",email:"a@example.invalid",subject:"Consulta general",message:"Hola"});
});
test("contact rejects invalid subject, oversized text and invalid email",()=>{
 for(const bad of [{...ticket,subject:"Injected"},{...ticket,message:"x".repeat(3001)},{...ticket,email:"invalid"}])assert.throws(()=>validateContact(bad));
});
