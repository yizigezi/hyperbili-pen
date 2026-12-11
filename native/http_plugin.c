#include "quickjs.h"
#include "ca_bundle_generated.h"
#include <pthread.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <unistd.h>
#include <sys/wait.h>
#include <fcntl.h>
#include <errno.h>
#include <time.h>

extern void registerCModuleLoader(const char*, JSModuleDef* (*)(JSContext*, const char*));
#define TASK_LIMIT 8
#define WORKER_COUNT 2
#define TASK_REAP_SECONDS 120
#define OUTPUT_LIMIT (2 * 1024 * 1024)
typedef struct task {
  uint64_t id;
  char *url, *method, *body, **headers;
  size_t header_count;
  char *output;
  int done, ok;
  time_t completed_at;
  char error[160];
  struct task *all_next, *queue_next;
} task;
static pthread_mutex_t mutex = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t ready = PTHREAD_COND_INITIALIZER;
static pthread_t workers[WORKER_COUNT];
static unsigned workers_started;
static task *queue_head, *queue_tail, *all_tasks;
static unsigned outstanding;
static uint64_t next_id = 1;
static int started, stopping;

static void free_task(task *t) {
  size_t i;
  if (!t) return;
  free(t->url); free(t->method); free(t->body); free(t->output);
  for (i=0;i<t->header_count;i++) free(t->headers[i]);
  free(t->headers); free(t);
}
static char *read_child_output(int fd, size_t *length) {
  size_t cap=8192, used=0; char *buf=malloc(cap);
  if (!buf) return NULL;
  for (;;) {
    ssize_t n;
    if (used==cap) {
      char *next;
      if (cap >= OUTPUT_LIMIT) { free(buf); errno=EFBIG; return NULL; }
      cap *= 2; if (cap > OUTPUT_LIMIT) cap=OUTPUT_LIMIT;
      next=realloc(buf,cap); if(!next){free(buf);return NULL;} buf=next;
    }
    n=read(fd,buf+used,cap-used);
    if(n>0){used+=(size_t)n;continue;}
    if(n==0)break;
    if(errno==EINTR)continue;
    free(buf);return NULL;
  }
  if(used==cap){char *next=realloc(buf,cap+1);if(!next){free(buf);return NULL;}buf=next;}
  buf[used]=0; *length=used; return buf;
}
static int write_all_fd(int fd, const char *data, size_t length) {
  size_t offset=0;
  while(offset<length) {
    ssize_t n=write(fd,data+offset,length-offset);
    if(n>0){offset+=(size_t)n;continue;}
    if(n<0&&errno==EINTR)continue;
    return -1;
  }
  return 0;
}
static void perform(task *t) {
  int fds[2], status=0, cookie_fd=-1, body_fd=-1, ca_fd=-1;
  pid_t pid;
  size_t header_len=0, body_len=0, i, p=0;
  char cookie_path[]="/tmp/hyperhttp-cookie-XXXXXX";
  char body_path[]="/tmp/hyperhttp-body-XXXXXX";
  char ca_path[]="/tmp/hyperhttp-ca-XXXXXX";
  char *header_output=NULL, *body_output=NULL, **argv;
  size_t argc=24 + t->header_count*2 + (t->body ? 2 : 0);
  argv=calloc(argc+1,sizeof(char*));
  if(!argv){snprintf(t->error,sizeof(t->error),"out of memory");return;}

  /* Separate redirect headers from the final response body. This avoids
     trying to infer hop boundaries from a mixed -i output stream. */
  body_fd=mkstemp(body_path);
  if(body_fd<0){snprintf(t->error,sizeof(t->error),"body temp file create failed (%d)",errno);free(argv);return;}
  close(body_fd);
  cookie_fd=mkstemp(cookie_path);
  if(cookie_fd<0){snprintf(t->error,sizeof(t->error),"cookie jar create failed (%d)",errno);unlink(body_path);free(argv);return;}
  close(cookie_fd);
  ca_fd=mkstemp(ca_path);
  if(ca_fd<0){snprintf(t->error,sizeof(t->error),"CA bundle temp file create failed (%d)",errno);unlink(cookie_path);unlink(body_path);unlink(ca_path);free(argv);return;}
  if(write_all_fd(ca_fd,HYPERHTTP_CA_BUNDLE,sizeof(HYPERHTTP_CA_BUNDLE)-1)<0){
    snprintf(t->error,sizeof(t->error),"write CA bundle failed (%d)",errno);
    close(ca_fd);unlink(ca_path);unlink(cookie_path);unlink(body_path);unlink(ca_path);free(argv);return;
  }
  close(ca_fd);

  argv[p++]="curl"; argv[p++]="-sS";
  argv[p++]="-L"; argv[p++]="--max-redirs"; argv[p++]="10";
  /* Empty -b enables curl's in-memory cookie engine; -c persists the jar
     only for this request so Set-Cookie is applied on subsequent hops. */
  argv[p++]="--cookie"; argv[p++]="";
  argv[p++]="--cookie-jar"; argv[p++]=cookie_path;
  argv[p++]="--cacert"; argv[p++]=ca_path;
  argv[p++]="--dump-header"; argv[p++]="-";
  argv[p++]="--output"; argv[p++]=body_path;
  argv[p++]="--max-time"; argv[p++]="25";
  argv[p++]="--connect-timeout"; argv[p++]="10";
  argv[p++]="--request"; argv[p++]=t->method;
  for(i=0;i<t->header_count;i++){argv[p++]="-H";argv[p++]=t->headers[i];}
  if(t->body){argv[p++]="--data-binary";argv[p++]=t->body;}
  argv[p++]="--url"; argv[p++]=t->url; argv[p]=NULL;

  if(pipe(fds)<0){
    snprintf(t->error,sizeof(t->error),"pipe failed (%d)",errno);
    unlink(cookie_path);unlink(body_path);unlink(ca_path);free(argv);return;
  }
  pid=fork();
  if(pid<0){
    snprintf(t->error,sizeof(t->error),"fork failed (%d)",errno);
    close(fds[0]);close(fds[1]);unlink(cookie_path);unlink(body_path);unlink(ca_path);free(argv);return;
  }
  if(pid==0){
    int nullfd=open("/dev/null",O_WRONLY);
    dup2(fds[1],STDOUT_FILENO);
    if(nullfd>=0){dup2(nullfd,STDERR_FILENO);close(nullfd);}
    close(fds[0]);close(fds[1]);
    execvp("curl",argv);
    _exit(127);
  }
  free(argv);
  close(fds[1]);
  header_output=read_child_output(fds[0],&header_len);
  close(fds[0]);
  while(waitpid(pid,&status,0)<0&&errno==EINTR){}
  unlink(cookie_path);unlink(ca_path);

  body_fd=open(body_path,O_RDONLY);
  if(body_fd>=0){body_output=read_child_output(body_fd,&body_len);close(body_fd);}
  unlink(body_path);
  if(!header_output||!body_output){
    snprintf(t->error,sizeof(t->error),"read curl headers/body failed or response too large (%d)",errno);
    free(header_output);free(body_output);return;
  }
  if(header_len + body_len + 4 > OUTPUT_LIMIT){
    snprintf(t->error,sizeof(t->error),"HTTP response exceeds %u bytes",OUTPUT_LIMIT);
    free(header_output);free(body_output);return;
  }
  t->output=malloc(header_len+body_len+5);
  if(!t->output){
    snprintf(t->error,sizeof(t->error),"out of memory");
    free(header_output);free(body_output);return;
  }
  memcpy(t->output,header_output,header_len);
  memcpy(t->output+header_len,"\r\n\r\n",4);
  memcpy(t->output+header_len+4,body_output,body_len);
  t->output[header_len+4+body_len]=0;
  free(header_output);free(body_output);

  if(WIFEXITED(status)&&WEXITSTATUS(status)==0)t->ok=1;
  else snprintf(t->error,sizeof(t->error),"curl failed (exit %d)",WIFEXITED(status)?WEXITSTATUS(status):-1);
}
static void *worker_main(void *unused) {
  (void)unused;
  for(;;){task *t;
    pthread_mutex_lock(&mutex);
    while(!queue_head&&!stopping)pthread_cond_wait(&ready,&mutex);
    if(!queue_head&&stopping){pthread_mutex_unlock(&mutex);break;}
    t=queue_head;queue_head=t->queue_next;if(!queue_head)queue_tail=NULL;
    pthread_mutex_unlock(&mutex);
    perform(t);
    pthread_mutex_lock(&mutex);t->done=1;t->completed_at=time(NULL);pthread_mutex_unlock(&mutex);
  }
  return NULL;
}
static int ensure_worker(void) {
  int rc=0;
  pthread_mutex_lock(&mutex);
  if(!started){
    stopping=0;
    workers_started=0;
    while(workers_started<WORKER_COUNT){
      rc=pthread_create(&workers[workers_started],NULL,worker_main,NULL);
      if(rc)break;
      workers_started++;
    }
    if(workers_started==WORKER_COUNT)started=1;
    else{
      stopping=1;
      pthread_cond_broadcast(&ready);
      pthread_mutex_unlock(&mutex);
      while(workers_started) pthread_join(workers[--workers_started],NULL);
      pthread_mutex_lock(&mutex);
      stopping=0;
    }
  }
  pthread_mutex_unlock(&mutex);
  return rc;
}
static void reap_expired_locked(time_t now) {
  task **p=&all_tasks,*t;
  while((t=*p)!=NULL){
    if(t->done && t->completed_at && now-t->completed_at>=TASK_REAP_SECONDS){
      *p=t->all_next;
      if(outstanding)outstanding--;
      free_task(t);
    }else p=&t->all_next;
  }
}
static JSValue js_submit(JSContext *ctx, JSValueConst this_val, int argc, JSValueConst *argv) {
  task *t; const char *url,*method,*body=NULL; JSValue item; uint32_t n=0,i;
  (void)this_val;
  if(argc<3||!JS_IsString(argv[0])||!JS_IsString(argv[1])||!JS_IsArray(ctx,argv[2]))
    return JS_ThrowTypeError(ctx,"hyperHttp.submit(url, method, headers[], body?)");
  url=JS_ToCString(ctx,argv[0]);method=JS_ToCString(ctx,argv[1]);
  if(argc>3&&!JS_IsNull(argv[3])&&!JS_IsUndefined(argv[3]))body=JS_ToCString(ctx,argv[3]);
  if(!url||!method){if(url)JS_FreeCString(ctx,url);if(method)JS_FreeCString(ctx,method);if(body)JS_FreeCString(ctx,body);return JS_ThrowTypeError(ctx,"invalid HTTP arguments");}
  { JSValue lenv=JS_GetPropertyStr(ctx,argv[2],"length"); if(JS_ToUint32(ctx,&n,lenv)<0){JS_FreeValue(ctx,lenv);JS_FreeCString(ctx,url);JS_FreeCString(ctx,method);if(body)JS_FreeCString(ctx,body);return JS_ThrowTypeError(ctx,"headers must be an array");} JS_FreeValue(ctx,lenv); }
  if(n>64){JS_FreeCString(ctx,url);JS_FreeCString(ctx,method);if(body)JS_FreeCString(ctx,body);return JS_ThrowRangeError(ctx,"too many HTTP headers");}
  t=calloc(1,sizeof(*t));if(!t){JS_FreeCString(ctx,url);JS_FreeCString(ctx,method);if(body)JS_FreeCString(ctx,body);return JS_ThrowOutOfMemory(ctx);}
  t->url=strdup(url);t->method=strdup(method);t->body=body?strdup(body):NULL;
  t->headers=calloc(n?n:1,sizeof(char*));t->header_count=n;
  for(i=0;i<n;i++){item=JS_GetPropertyUint32(ctx,argv[2],i);const char *v=JS_ToCString(ctx,item);if(v)t->headers[i]=strdup(v);JS_FreeValue(ctx,item);if(v)JS_FreeCString(ctx,v);}
  JS_FreeCString(ctx,url);JS_FreeCString(ctx,method);if(body)JS_FreeCString(ctx,body);
  for(i=0;i<n;i++)if(!t->headers[i]){free_task(t);return JS_ThrowOutOfMemory(ctx);}
  if(!t->url||!t->method||(body&&!t->body)){free_task(t);return JS_ThrowOutOfMemory(ctx);}
  if(ensure_worker()){free_task(t);return JS_ThrowInternalError(ctx,"HTTP worker unavailable");}
  pthread_mutex_lock(&mutex);
  reap_expired_locked(time(NULL));
  if(outstanding>=TASK_LIMIT||stopping){pthread_mutex_unlock(&mutex);free_task(t);return JS_ThrowInternalError(ctx,"HTTP queue full");}
  t->id=next_id++;if(!next_id)next_id=1;t->all_next=all_tasks;all_tasks=t;outstanding++;
  if(queue_tail)queue_tail->queue_next=t;else queue_head=t;queue_tail=t;
  pthread_cond_signal(&ready);pthread_mutex_unlock(&mutex);
  return JS_NewInt64(ctx,(int64_t)t->id);
}
static JSValue js_poll(JSContext *ctx,JSValueConst this_val,int argc,JSValueConst *argv) {
  int64_t id;task **p,*t;JSValue obj;(void)this_val;
  if(argc<1||JS_ToInt64(ctx,&id,argv[0])<0||id<=0)return JS_ThrowTypeError(ctx,"hyperHttp.poll(id)");
  pthread_mutex_lock(&mutex);for(p=&all_tasks;*p&&(*p)->id!=(uint64_t)id;p=&(*p)->all_next){}
  t=*p;if(!t){pthread_mutex_unlock(&mutex);return JS_ThrowInternalError(ctx,"HTTP task not found");}
  if(!t->done){pthread_mutex_unlock(&mutex);return JS_NULL;}
  *p=t->all_next;if(outstanding)outstanding--;pthread_mutex_unlock(&mutex);
  obj=JS_NewObject(ctx);JS_SetPropertyStr(ctx,obj,"ok",JS_NewBool(ctx,t->ok));
  JS_SetPropertyStr(ctx,obj,"error",JS_NewString(ctx,t->error));
  if(t->output)JS_SetPropertyStr(ctx,obj,"raw",JS_NewStringLen(ctx,t->output,strlen(t->output)));
  free_task(t);return obj;
}
static int module_init(JSContext *ctx,JSModuleDef *m) {
  JSValue api=JS_NewObject(ctx);if(JS_IsException(api))return -1;
  JS_SetPropertyStr(ctx,api,"submit",JS_NewCFunction(ctx,js_submit,"submit",4));
  JS_SetPropertyStr(ctx,api,"poll",JS_NewCFunction(ctx,js_poll,"poll",1));
  JS_SetModuleExport(ctx,m,"default",api);return 0;
}
static JSModuleDef *module_load(JSContext *ctx,const char *name) {
  JSModuleDef *m=JS_NewCModule(ctx,name,module_init);if(!m)return NULL;
  if(JS_AddModuleExport(ctx,m,"default")<0)return NULL;return m;
}
__attribute__((visibility("default"))) void custom_init_jsapis(void){registerCModuleLoader("hyperHttp",module_load);}
__attribute__((destructor)) static void shutdown_worker(void) {
  task *t,*next;unsigned i;
  pthread_mutex_lock(&mutex);
  if(!started){pthread_mutex_unlock(&mutex);return;}
  stopping=1;pthread_cond_broadcast(&ready);pthread_mutex_unlock(&mutex);
  for(i=0;i<workers_started;i++)pthread_join(workers[i],NULL);
  pthread_mutex_lock(&mutex);t=all_tasks;all_tasks=NULL;queue_head=queue_tail=NULL;outstanding=0;started=0;stopping=0;workers_started=0;pthread_mutex_unlock(&mutex);
  while(t){next=t->all_next;free_task(t);t=next;}
}
