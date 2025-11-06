/**
 * Transaction service for handling signed transactions from clients
 */

import { Transaction, PublicKey } from '@solana/web3.js';
import { getConnection, retryRpcOperation } from '../utils/solana.js';
import { storeTransaction } from '../db/database.js';

/**
 * Submit a signed transaction from the client
 */
export async function submitTransaction(
  serializedTransaction: string,
  marketPubkey?: string,
  userPubkey?: string
): Promise<string> {
  const connection = getConnection();
  const transaction = Transaction.from(Buffer.from(serializedTransaction, 'base64'));

  // Send transaction
  const signature = await retryRpcOperation(async (conn) => {
    return await conn.sendRawTransaction(transaction.serialize(), {
      skipPreflight: false,
      maxRetries: 3,
    });
  });

  // Wait for confirmation
  await retryRpcOperation(async (conn) => {
    const confirmation = await conn.confirmTransaction(signature, 'confirmed');
    if (confirmation.value.err) {
      throw new Error(`Transaction failed: ${JSON.stringify(confirmation.value.err)}`);
    }
    return confirmation;
  });

  // Store transaction record
  storeTransaction(
    signature,
    'unknown', // Type would be determined from transaction content
    marketPubkey,
    userPubkey
  );

  return signature;
}

/**
 * Get transaction status
 */
export async function getTransactionStatus(signature: string): Promise<{
  confirmed: boolean;
  success: boolean;
  error?: string;
}> {
  return retryRpcOperation(async (conn) => {
    const status = await conn.getSignatureStatus(signature);
    
    if (!status.value) {
      return { confirmed: false, success: false };
    }

    if (status.value.err) {
      return {
        confirmed: true,
        success: false,
        error: JSON.stringify(status.value.err),
      };
    }

    return {
      confirmed: status.value.confirmationStatus !== null,
      success: true,
    };
  });
}

