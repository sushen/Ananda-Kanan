package org.anandakanan.payments;
public class MatchTest {
 public static void main(String[] args){
  assert Match.searchable("bKash","ABC123");
  assert !Match.searchable("Nagad","ABC123");
  assert !Match.searchable("bKash","ABC%123");
  assert !Match.searchable("Other","ABC123");
  String msg="You have received Tk 1,000.50 from 01000000000. Fee Tk 0.00. Balance Tk 4,321.75. TrxID ABC123 at 01/01/2025 12:00";
  assert Match.amount("bkash",msg,"bKash","ABC123")==100050;
  assert Match.incoming(msg).id.equals("ABC123");
  assert Match.incoming(msg).paid==100050;
  Match.Receipt large=Match.incoming(msg.replace("1,000.50","13,500.00").replace("4,321.75","13,530.76"));
  assert large.paid==1350000&&large.phone.equals("01000000000");
  assert Match.incoming("Cash out "+msg)==null;
  assert Match.incoming(msg+" TrxID OTHER1")==null;
  assert Match.amount("Nagad","Money Received. Tk 100 from 01000000000. TxnID: ABC123","Nagad","ABC123")==10000;
  assert Match.amount("Other",msg,"bKash","ABC123")==-1;
  assert Match.amount("bKash",msg,"bKash","ABC12")==-1;
  assert Match.amount("bKash","Cash out "+msg,"bKash","ABC123")==-1;
  assert Match.status(10000,10000,false,true).equals("Verified");
  assert Match.status(10000,15000,false,true).equals("Verified");
  assert Match.status(10000,9000,false,true).equals("Underpaid");
  assert Match.status(10000,-1,false,true).equals("Pending");
  assert Match.status(10000,10000,true,true).equals("Duplicate");
  assert Match.status(10000,10000,false,false).equals("Review SMS");
  System.out.println("Payment checks passed");
 }
}
