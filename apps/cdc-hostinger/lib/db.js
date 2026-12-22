import mysql from "mysql2/promise";
let pool,ready;
export function database(){
 if(!pool){
  const {DB_HOST,DB_PORT,DB_NAME,DB_USER,DB_PASSWORD}=process.env;
  const url=process.env.DATABASE_URL?new URL(process.env.DATABASE_URL):null;
  if(!url&&(!DB_HOST||!DB_NAME||!DB_USER||!DB_PASSWORD))throw Error("Database is not configured");
  pool=mysql.createPool({host:url?url.hostname:DB_HOST,port:Number(url?.port||DB_PORT||3306),database:url?decodeURIComponent(url.pathname.slice(1)):DB_NAME,user:url?decodeURIComponent(url.username):DB_USER,password:url?decodeURIComponent(url.password):DB_PASSWORD,
   connectionLimit:5,waitForConnections:true,queueLimit:30,timezone:"Z",dateStrings:true,charset:"utf8mb4",enableKeepAlive:true,
   ...(process.env.DB_SSL==="true"?{ssl:{rejectUnauthorized:true}}:{})});
 }
 return pool;
}
const ddl=[
`create table if not exists rc_users(id char(36) primary key,email varchar(254) not null unique,password_hash varchar(256) not null,name varchar(150) not null,must_change boolean not null default false,created_at timestamp default current_timestamp)`,
`create table if not exists rc_sessions(token_hash char(64) primary key,user_id char(36) not null,expires_at datetime not null,index(user_id),foreign key(user_id) references rc_users(id))`,
`create table if not exists rc_attempts(key_hash char(64) primary key,failures int not null,window_start datetime not null)`,
`create table if not exists rc_cdcs(id char(36) primary key,name varchar(200) not null)`,
`create table if not exists rc_members(cdc_id char(36) not null,user_id char(36) not null,role varchar(32) not null,primary key(cdc_id,user_id),foreign key(cdc_id) references rc_cdcs(id),foreign key(user_id) references rc_users(id))`,
`create table if not exists rc_cdas(id char(36) primary key,cdc_id char(36) not null,name varchar(200) not null,address text,foreign key(cdc_id) references rc_cdcs(id),index(cdc_id))`,
`create table if not exists rc_executives(id char(36) primary key,cdc_id char(36) not null,full_name varchar(150) not null,position varchar(100) not null,phone varchar(50),email varchar(254),tenure_start date not null,tenure_end date,foreign key(cdc_id) references rc_cdcs(id),index(cdc_id))`,
`create table if not exists rc_records(id char(36) primary key,cdc_id char(36) not null,cda_id char(36),kind varchar(32) not null,title varchar(200) not null,details json not null,status varchar(20) not null,created_by char(36) not null,reviewed_by char(36),review_note text,created_at datetime not null default current_timestamp,updated_at datetime not null default current_timestamp on update current_timestamp,index(cdc_id,kind),foreign key(cdc_id) references rc_cdcs(id),foreign key(cda_id) references rc_cdas(id))`,
`create table if not exists rc_audit(id bigint auto_increment primary key,cdc_id char(36) not null,record_id char(36),actor char(36) not null,action varchar(50) not null,snapshot json not null,created_at datetime not null default current_timestamp,index(cdc_id,created_at))`,
`create table if not exists rc_files(path varchar(255) primary key,cdc_id char(36) not null,record_id char(36) not null,content longblob not null,filename varchar(200) not null,created_at datetime not null default current_timestamp,foreign key(record_id) references rc_records(id))`
];
export async function ensure(){
 if(!ready)ready=(async()=>{const db=database();for(const s of ddl)await db.query(s);return db;})().catch(e=>{ready=null;throw e});
 return ready;
}
export async function rows(db,sql,args=[]){const [r]=await db.execute(sql,args);return r;}
export async function transaction(fn){
 const db=await ensure(),c=await db.getConnection();
 try{await c.beginTransaction();const r=await fn(c);await c.commit();return r;}catch(e){await c.rollback();throw e;}finally{c.release();}
}
