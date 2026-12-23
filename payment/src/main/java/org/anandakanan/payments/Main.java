package org.anandakanan.payments;
import android.app.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import android.graphics.Color;
import android.database.Cursor;
import android.provider.Telephony;
import android.text.InputType;
import android.content.SharedPreferences;
import org.json.*;
import java.net.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import javax.net.ssl.HttpsURLConnection;

public class Main extends Activity {
 LinearLayout page;
 SharedPreferences prefs;
 boolean live,active,busy;
 final Handler handler=new Handler(Looper.getMainLooper());
 final ExecutorService worker=Executors.newSingleThreadExecutor();
 final Runnable poll=()->{if(active&&live&&!busy)sync(new JSONObject());};
 final int green=0xff16483e;
 int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 TextView label(LinearLayout parent,String s,int size,int color){
  TextView v=new TextView(this);v.setText(s);v.setTextSize(size);v.setTextColor(color);
  v.setPadding(0,dp(5),0,dp(5));parent.addView(v);return v;
 }
 void button(LinearLayout parent,String text,Runnable action){
  Button b=new Button(this);b.setText(text);b.setAllCaps(false);b.setTextColor(green);
  b.setOnClickListener(v->{if(!busy)action.run();});parent.addView(b);
 }
 public void onCreate(Bundle state){
  super.onCreate(state);
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  prefs=getSharedPreferences("receiver",MODE_PRIVATE);
  ScrollView scroll=new ScrollView(this);scroll.setBackgroundColor(0xfff6f4ec);
  page=new LinearLayout(this);page.setOrientation(LinearLayout.VERTICAL);
  scroll.addView(page);setContentView(scroll);
  scroll.setOnApplyWindowInsetsListener((v,i)->{
   v.setPadding(dp(18),i.getSystemWindowInsetTop()+dp(16),dp(18),i.getSystemWindowInsetBottom()+dp(16));return i;
  });
  demo();
 }
 protected void onResume(){super.onResume();active=true;if(live&&!busy)poll.run();}
 protected void onPause(){active=false;handler.removeCallbacks(poll);super.onPause();}
 protected void onDestroy(){worker.shutdown();super.onDestroy();}
 void header(String state){
  page.removeAllViews();
  label(page,"আনন্দকানন   /   PAYMENTS",15,green);
  label(page,live?"Payment inbox":"Practice inbox",30,green);
  label(page,state,15,0xff795333);
 }
 void card(String provider,String id,int due,int paid,String status,String order,String volume){
  LinearLayout box=new LinearLayout(this);box.setOrientation(LinearLayout.VERTICAL);
  box.setPadding(dp(14),dp(10),dp(14),dp(10));box.setBackgroundColor(Color.WHITE);
  LinearLayout.LayoutParams params=new LinearLayout.LayoutParams(-1,-2);params.topMargin=dp(12);page.addView(box,params);
  if(live)label(box,volume+"  ·  "+order.substring(Math.max(0,order.length()-8)),14,green);
  label(box,provider+"   ·   "+id,19,green);
  label(box,"Due ৳"+due/100.0+"     Received "+(paid<0?"—":"৳"+paid/100.0),15,Color.DKGRAY);
  label(box,status,17,status.equals("Verified")?green:0xffa44821);
  if(live&&!order.startsWith("PREVIEW-")){
   button(box,"Correct transaction ID",()->prompt("Correct ID",false,value->submit(order,id,value,"",paid)));
   if(!status.equals("Duplicate"))button(box,"Approve after checking account",()->prompt("Reason for manual approval",false,value->submit(order,id,id,value,paid)));
  }
 }
 void demo(){
  live=false;handler.removeCallbacks(poll);
  header("5 simulated forms  ·  Local lookup is separate");
  button(page,"Connect payment sheet",this::connect);
  smsControls();
  boolean delayed=prefs.getBoolean("delay",false);
  button(page,delayed?"Reset samples":"Simulate delayed receipt",()->{prefs.edit().putBoolean("delay",!delayed).apply();demo();});
  Set<String> used=new HashSet<>();
  String[] ids={"TEST01","TEST02","TEST03","TEST04","TEST01"};
  int[] amounts={100,150,90,delayed?100:-1,100};
  for(int i=0;i<5;i++){
   String p=i%2==0?"bKash":"Nagad",id=ids[i],key=Match.key(p,id);
   int paid=amounts[i]<0?-1:Match.amount(p,"You have received Tk "+amounts[i]+" from 01000000000. TrxID "+id,p,id);
   String s=Match.status(10000,paid,used.contains(key),true);
   if(s.equals("Verified"))used.add(key);
   card(p,id,10000,paid,s,"","");
  }
 }
 interface Answer{void accept(String value);}
 void prompt(String title,boolean secret,Answer answer){
  EditText input=new EditText(this);
  input.setInputType(InputType.TYPE_CLASS_TEXT|(secret?InputType.TYPE_TEXT_VARIATION_PASSWORD:0));
  input.setSaveEnabled(false);
  new AlertDialog.Builder(this).setTitle(title).setView(input).setNegativeButton("Cancel",null)
   .setPositiveButton("Continue",(d,w)->{String s=input.getText().toString().trim();if(!s.isEmpty())answer.accept(s);}).show();
 }
 void connect(){
  if(prefs.contains("url")){live=true;poll.run();return;}
  prompt("Apps Script web app URL",false,url->{
   if(!url.matches("https://script\\.google\\.com/macros/s/[A-Za-z0-9_-]+/exec")){toast("Invalid deployment URL");return;}
   prompt("Receiver key",true,key->{prefs.edit().putString("url",url).putString("key",key).apply();live=true;poll.run();});
  });
 }
 void toast(String msg){Toast.makeText(this,msg,Toast.LENGTH_LONG).show();}
 boolean allowed(){return checkSelfPermission(android.Manifest.permission.READ_SMS)==0;}
 void controls(String state){
  header(state);
  button(page,"Refresh now",poll);
  smsControls();
  button(page,"Disconnect and forget key",()->{prefs.edit().remove("url").remove("key").apply();demo();});
 }
 void smsControls(){
  if(getPackageName().equals("org.anandakanan.manual"))label(page,"Manual review only · No SMS access",15,green);
  else if(!allowed())button(page,"Allow local bKash SMS search",()->new AlertDialog.Builder(this)
   .setMessage("Android grants inbox access. The app reads the latest incoming bKash receipt and checks pending bKash orders. Local lookup stays on this device. Approving a connected order sends the matched amount to your sheet.")
   .setPositiveButton("Continue",(d,w)->requestPermissions(new String[]{android.Manifest.permission.READ_SMS},1)).setNegativeButton("Cancel",null).show());
  else button(page,"Find latest bKash receipt",this::latestReceipt);
 }
 void latestReceipt(){
   worker.execute(()->{
    Match.Receipt receipt=lookup(null);
    runOnUiThread(()->{
     if(isFinishing()||isDestroyed())return;
     String result=receipt.paid==-2?"SMS search unavailable":receipt.paid<0?"No incoming bKash receipt found":
      String.format(Locale.ROOT,"Transaction ID: %s\nReceived ৳%.2f",receipt.id,receipt.paid/100.0);
     new AlertDialog.Builder(this).setTitle("Local bKash lookup").setMessage(result+"\nNo order was approved.").setPositiveButton("OK",null).show();
    });
   });
 }
 public void onRequestPermissionsResult(int code,String[] names,int[] results){
  super.onRequestPermissionsResult(code,names,results);
  if(live)poll.run();else demo();
  if(code==1&&allowed())latestReceipt();
 }
 void submit(String order,String old,String id,String reason,int amount){
  try{sync(new JSONObject().put("order",order).put("old",old).put("id",id).put("reason",reason).put("amount",amount));}
  catch(JSONException e){toast("Invalid entry");}
 }
 int search(String p,String id){
  if(!Match.searchable(p,id)||!allowed())return -1;
  return lookup(id).paid;
 }
 Match.Receipt lookup(String id){
  Match.Receipt unavailable=new Match.Receipt("",-2);
  if(!allowed())return unavailable;
  try(Cursor c=getContentResolver().query(Telephony.Sms.Inbox.CONTENT_URI,new String[]{"body"},
    "address = ? COLLATE NOCASE AND body LIKE ?"+(id==null?"":" AND body LIKE ?"),
    id==null?new String[]{"bKash","You have received Tk%"}:new String[]{"bKash","You have received Tk%","%"+id+"%"},"date DESC")){
   if(c==null)return unavailable;
   while(c.moveToNext()){
    Match.Receipt receipt=Match.incoming(c.getString(0));
    if(receipt!=null&&(id==null||id.equalsIgnoreCase(receipt.id)))return receipt;
   }
  }catch(SecurityException|IllegalArgumentException|android.database.SQLException e){return unavailable;}
  return new Match.Receipt("",-1);
 }
 JSONArray exchange(JSONObject request) throws Exception {
    request.put("key",prefs.getString("key",""));
    HttpsURLConnection c=(HttpsURLConnection)new URL(prefs.getString("url","")).openConnection();
    c.setConnectTimeout(12000);c.setReadTimeout(20000);c.setDoOutput(true);
    c.setRequestProperty("Content-Type","application/json");
    try(OutputStream out=c.getOutputStream()){out.write(request.toString().getBytes("UTF-8"));}
    StringBuilder buf=new StringBuilder();
    try(BufferedReader r=new BufferedReader(new InputStreamReader(c.getInputStream(),"UTF-8"))){
     String line;while((line=r.readLine())!=null)buf.append(line);
    }finally{c.disconnect();}
    return new JSONObject(buf.toString()).getJSONArray("orders");
 }
 void sync(JSONObject request){
  if(busy||!live)return;
  busy=true;handler.removeCallbacks(poll);
  worker.execute(()->{
   try{
    JSONArray orders=exchange(request);
    List<Runnable> cards=new ArrayList<>();
    JSONArray matches=new JSONArray();
    for(int i=0;i<orders.length();i++){
     JSONObject row=orders.getJSONObject(i);
     String p=row.getString("provider"),id=row.getString("id"),order=row.getString("order");
     Match.Receipt receipt=Match.searchable(p,id)?lookup(id):new Match.Receipt("",-1);
     int due=row.getInt("due"),paid=receipt.paid;
     String volume=row.optString("volume");
     if(order.startsWith("PREVIEW-")&&row.optBoolean("preview")&&"bKash".equals(p)
        &&due>0&&due<=15000&&paid>0&&(paid>=due||row.optBoolean("credit"))&&!row.getBoolean("used")){
      matches.put(new JSONObject().put("order",order).put("id",id).put("paid",paid).put("phone",receipt.phone));
      continue;
     }
     String status=paid==-2?"SMS search unavailable":Match.status(due,paid,row.getBoolean("used"),false);
     cards.add(()->card(p,id,due,paid,status,order,volume));
    }
    if(matches.length()>0)exchange(new JSONObject().put("previewMatches",matches));
    runOnUiThread(()->{
     controls((matches.length()>0?"Test receipt matched · ":"")+cards.size()+" open forms · Refreshes every minute while open");
     for(Runnable draw:cards)draw.run();
    });
   }catch(Exception e){runOnUiThread(()->controls("Sync failed. Check connection, key and sheet. Refresh before retrying approval."));}
   finally{runOnUiThread(()->{busy=false;if(active&&live)handler.postDelayed(poll,60000);});}
  });
 }
}



