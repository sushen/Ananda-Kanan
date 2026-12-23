package org.anandakanan.payments;
import java.util.regex.*;
import java.math.BigDecimal;
import java.util.Locale;

final class Match {
 static final class Receipt {
  final String id;
  final int paid;
  final String phone;
  Receipt(String id,int paid){this(id,paid,"");}
  Receipt(String id,int paid,String phone){this.id=id;this.paid=paid;this.phone=phone;}
 }
 static Receipt incoming(String body){
  if(body==null||!body.regionMatches(true,0,"You have received Tk",0,20))return null;
  Matcher m=ID.matcher(body);
  if(!m.find())return null;
  String id=m.group(1);
  int paid=amount("bKash",body,"bKash",id);
  Matcher phone=PHONE.matcher(body);
  return paid>0&&phone.find()?new Receipt(id,paid,phone.group(1)):null;
 }
 static boolean searchable(String provider,String id){
  return "bKash".equals(provider)&&id!=null&&id.matches("[A-Za-z0-9]{5,32}");
 }
 static final Pattern MONEY=Pattern.compile("(?i)^(?:you have received|money received(?: from (?:\\+?88)?01\\d{9})?)[\\s.:]*(?:tk\\.?|bdt)\\s*(\\d+(?:,\\d{3})*(?:\\.\\d{1,2})?)(?=\\s|[.,](?:\\s|$)|$)");
 static final Pattern ID=Pattern.compile("(?i)\\b(?:trxid|txn\\s*id|transaction\\s*id|txnid)[:\\s]+([a-z0-9]{5,32})(?=[\\s.,]|$)");
 static final Pattern PHONE=Pattern.compile("(?i)\\bfrom\\s+(?:\\+?88)?(01\\d{9})\\b");
 static String key(String provider,String id){return provider+":"+id.trim().toUpperCase(Locale.ROOT);}
 static int amount(String sender,String body,String provider,String id){
  if(!provider.equalsIgnoreCase(sender)||body==null||!provider.matches("bKash|Nagad"))return -1;
  Matcher m=MONEY.matcher(body.trim()),t=ID.matcher(body),phone=PHONE.matcher(body);
  if(!m.find()||!t.find()||!phone.find()||!id.equalsIgnoreCase(t.group(1))||t.find())return -1;
  try{return new BigDecimal(m.group(1).replace(",","")).movePointRight(2).intValueExact();}
  catch(ArithmeticException ex){return -1;}
 }
 static String status(int due,int paid,boolean used,boolean simulated){
  if(used)return "Duplicate";
  if(paid<0)return "Pending";
  if(paid<due)return "Underpaid";
  return simulated?"Verified":"Review SMS";
 }
}
