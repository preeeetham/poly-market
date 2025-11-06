use anchor_lang::prelude::*;

declare_id!("4UedL1ASHVoxN3xrZnmAhRZkd5RRSGa35hZK4eaoSnrZ");

#[program]
pub mod polymarket {
    use super::*;

    /// Initialize a new prediction market
    pub fn initialize_market(
        ctx: Context<InitializeMarket>,
        question: String,
        description: String,
        expiry_timestamp: i64,
    ) -> Result<()> {
        let market = &mut ctx.accounts.market;
        let clock = Clock::get()?;

        require!(
            expiry_timestamp > clock.unix_timestamp,
            ErrorCode::InvalidExpiryTime
        );
        require!(
            question.len() > 0 && question.len() <= 200,
            ErrorCode::InvalidQuestionLength
        );

        market.creator = ctx.accounts.creator.key();
        market.question = question;
        market.description = description;
        market.expiry_timestamp = expiry_timestamp;
        market.yes_liquidity = 0;
        market.no_liquidity = 0;
        market.is_settled = false;
        market.outcome = None;
        market.bump = ctx.bumps.market;

        msg!("Market initialized: {}", market.key());
        Ok(())
    }

    /// Place a bet on a market outcome
    pub fn place_bet(
        ctx: Context<PlaceBet>,
        amount: u64,
        outcome: bool, // true = YES, false = NO
    ) -> Result<()> {
        let market = &mut ctx.accounts.market;
        let bet_account = &mut ctx.accounts.bet_account;
        let clock = Clock::get()?;

        require!(
            clock.unix_timestamp < market.expiry_timestamp,
            ErrorCode::MarketExpired
        );
        require!(!market.is_settled, ErrorCode::MarketAlreadySettled);
        require!(amount > 0, ErrorCode::InvalidBetAmount);
        require!(amount >= 10_000_000, ErrorCode::BetTooSmall); // Minimum 0.01 SOL

        // Transfer SOL from user to escrow
        anchor_lang::solana_program::program::invoke(
            &anchor_lang::solana_program::system_instruction::transfer(
                &ctx.accounts.user.key(),
                &ctx.accounts.escrow.key(),
                amount,
            ),
            &[
                ctx.accounts.user.to_account_info(),
                ctx.accounts.escrow.to_account_info(),
                ctx.accounts.system_program.to_account_info(),
            ],
        )?;

        // Check if bet account already exists (has data initialized)
        let is_new_account = bet_account.user == Pubkey::default();
        
        if !is_new_account && bet_account.amount > 0 {
            // User already has a bet, add to existing
            bet_account.amount = bet_account
                .amount
                .checked_add(amount)
                .ok_or(ErrorCode::Overflow)?;
        } else {
            // New bet account - get bump from seeds
            let market_key = market.key();
            let user_key = ctx.accounts.user.key();
            let seeds = &[
                b"bet",
                market_key.as_ref(),
                user_key.as_ref(),
            ];
            let (_, bump) = Pubkey::find_program_address(seeds, ctx.program_id);
            
            bet_account.user = user_key;
            bet_account.market = market_key;
            bet_account.outcome = outcome;
            bet_account.amount = amount;
            bet_account.is_withdrawn = false;
            bet_account.bump = bump;
        }

        // Update liquidity pools atomically
        if outcome {
            market.yes_liquidity = market
                .yes_liquidity
                .checked_add(amount)
                .ok_or(ErrorCode::Overflow)?;
        } else {
            market.no_liquidity = market
                .no_liquidity
                .checked_add(amount)
                .ok_or(ErrorCode::Overflow)?;
        }

        msg!(
            "Bet placed: {} lamports on {} (YES: {}, NO: {})",
            amount,
            if outcome { "YES" } else { "NO" },
            market.yes_liquidity,
            market.no_liquidity
        );

        Ok(())
    }

    /// Withdraw a bet before market expiry
    pub fn withdraw_bet(ctx: Context<WithdrawBet>) -> Result<()> {
        let market = &mut ctx.accounts.market;
        let bet_account = &mut ctx.accounts.bet_account;
        let clock = Clock::get()?;

        require!(
            clock.unix_timestamp < market.expiry_timestamp,
            ErrorCode::MarketExpired
        );
        require!(!bet_account.is_withdrawn, ErrorCode::AlreadyWithdrawn);
        require!(bet_account.amount > 0, ErrorCode::NoBetToWithdraw);
        
        // Verify the bump matches the stored bump (security check)
        let (expected_pda, expected_bump) = Pubkey::find_program_address(
            &[
                b"bet",
                market.key().as_ref(),
                bet_account.user.as_ref(),
            ],
            ctx.program_id,
        );
        require!(
            expected_pda == bet_account.key(),
            ErrorCode::UnauthorizedWithdrawal
        );
        require!(
            expected_bump == bet_account.bump,
            ErrorCode::UnauthorizedWithdrawal
        );

        let withdraw_amount = bet_account.amount;
        
        // Calculate withdrawal fee (1% to discourage gaming)
        let fee = withdraw_amount
            .checked_div(100)
            .ok_or(ErrorCode::Overflow)?;
        let amount_after_fee = withdraw_amount
            .checked_sub(fee)
            .ok_or(ErrorCode::Overflow)?;

        // Remove from liquidity pool
        if bet_account.outcome {
            require!(
                market.yes_liquidity >= withdraw_amount,
                ErrorCode::InsufficientLiquidity
            );
            market.yes_liquidity = market
                .yes_liquidity
                .checked_sub(withdraw_amount)
                .ok_or(ErrorCode::Overflow)?;
        } else {
            require!(
                market.no_liquidity >= withdraw_amount,
                ErrorCode::InsufficientLiquidity
            );
            market.no_liquidity = market
                .no_liquidity
                .checked_sub(withdraw_amount)
                .ok_or(ErrorCode::Overflow)?;
        }

        // Mark as withdrawn
        bet_account.is_withdrawn = true;
        bet_account.amount = 0;

        // Transfer back to user (minus fee)
        **ctx.accounts.escrow.to_account_info().try_borrow_mut_lamports()? -= amount_after_fee;
        **ctx.accounts.user.to_account_info().try_borrow_mut_lamports()? += amount_after_fee;

        msg!(
            "Bet withdrawn: {} lamports (fee: {}). New liquidity YES: {}, NO: {}",
            amount_after_fee,
            fee,
            market.yes_liquidity,
            market.no_liquidity
        );

        Ok(())
    }

    /// Settle a market after expiry
    pub fn settle_market(ctx: Context<SettleMarket>, outcome: bool) -> Result<()> {
        let market = &mut ctx.accounts.market;
        let clock = Clock::get()?;

        require!(
            clock.unix_timestamp >= market.expiry_timestamp,
            ErrorCode::MarketNotExpired
        );
        require!(!market.is_settled, ErrorCode::MarketAlreadySettled);
        require!(
            ctx.accounts.creator.key() == market.creator,
            ErrorCode::UnauthorizedSettlement
        );

        market.is_settled = true;
        market.outcome = Some(outcome);

        msg!(
            "Market settled: {} (YES: {}, NO: {})",
            if outcome { "YES" } else { "NO" },
            market.yes_liquidity,
            market.no_liquidity
        );

        Ok(())
    }

    /// Claim winnings after market settlement
    pub fn claim_winnings(ctx: Context<ClaimWinnings>) -> Result<()> {
        let market = &ctx.accounts.market;
        let bet_account = &mut ctx.accounts.bet_account;

        require!(market.is_settled, ErrorCode::MarketNotSettled);
        require!(
            market.outcome.is_some(),
            ErrorCode::OutcomeNotSet
        );
        require!(
            bet_account.outcome == market.outcome.unwrap(),
            ErrorCode::NotWinningOutcome
        );
        require!(!bet_account.is_withdrawn, ErrorCode::AlreadyWithdrawn);
        require!(bet_account.amount > 0, ErrorCode::NoBetToClaim);

        let user_stake = bet_account.amount;
        let winning_pool = if market.outcome.unwrap() {
            market.yes_liquidity
        } else {
            market.no_liquidity
        };
        let losing_pool = if market.outcome.unwrap() {
            market.no_liquidity
        } else {
            market.yes_liquidity
        };

        // Calculate proportional payout
        // payout = user_stake + (user_stake / winning_pool) * losing_pool
        let payout = if winning_pool > 0 && losing_pool > 0 {
            let share = (user_stake as u128)
                .checked_mul(losing_pool as u128)
                .ok_or(ErrorCode::Overflow)?;
            let share = share
                .checked_div(winning_pool as u128)
                .ok_or(ErrorCode::Overflow)?;
            user_stake
                .checked_add(share as u64)
                .ok_or(ErrorCode::Overflow)?
        } else {
            user_stake
        };

        // Mark as withdrawn (claimed)
        bet_account.is_withdrawn = true;
        bet_account.amount = 0;

        // Transfer winnings to user
        **ctx.accounts.escrow.to_account_info().try_borrow_mut_lamports()? -= payout;
        **ctx.accounts.user.to_account_info().try_borrow_mut_lamports()? += payout;

        msg!(
            "Winnings claimed: {} lamports (stake: {}, profit: {})",
            payout,
            user_stake,
            payout.saturating_sub(user_stake)
        );

        Ok(())
    }
}

#[derive(Accounts)]
#[instruction(question: String)]
pub struct InitializeMarket<'info> {
    #[account(
        init,
        payer = creator,
        space = 8 + Market::LEN,
        seeds = [
            b"market",
            &anchor_lang::solana_program::hash::hash(question.as_bytes()).to_bytes()[..],
            creator.key().as_ref()
        ],
        bump
    )]
    pub market: Account<'info, Market>,
    
    #[account(mut)]
    pub creator: Signer<'info>,
    
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct PlaceBet<'info> {
    #[account(mut)]
    pub market: Account<'info, Market>,
    
    #[account(
        init_if_needed,
        payer = user,
        space = 8 + BetAccount::LEN,
        seeds = [b"bet", market.key().as_ref(), user.key().as_ref()],
        bump
    )]
    pub bet_account: Account<'info, BetAccount>,
    
    /// CHECK: Escrow account - system account that holds SOL
    /// No initialization needed, it's just a regular system account
    #[account(
        mut,
        seeds = [b"escrow", market.key().as_ref()],
        bump
    )]
    pub escrow: UncheckedAccount<'info>,
    
    #[account(mut)]
    pub user: Signer<'info>,
    
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct WithdrawBet<'info> {
    #[account(mut)]
    pub market: Account<'info, Market>,
    
    #[account(
        mut,
        seeds = [b"bet", market.key().as_ref(), user.key().as_ref()],
        bump,
        has_one = user @ ErrorCode::UnauthorizedWithdrawal
    )]
    pub bet_account: Account<'info, BetAccount>,
    
    /// CHECK: Escrow account
    #[account(
        mut,
        seeds = [b"escrow", market.key().as_ref()],
        bump
    )]
    pub escrow: UncheckedAccount<'info>,
    
    #[account(mut)]
    pub user: Signer<'info>,
    
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct SettleMarket<'info> {
    #[account(mut)]
    pub market: Account<'info, Market>,
    
    pub creator: Signer<'info>,
}

#[derive(Accounts)]
pub struct ClaimWinnings<'info> {
    #[account(mut)]
    pub market: Account<'info, Market>,
    
    #[account(
        mut,
        seeds = [b"bet", market.key().as_ref(), user.key().as_ref()],
        bump,
        has_one = user @ ErrorCode::UnauthorizedWithdrawal
    )]
    pub bet_account: Account<'info, BetAccount>,
    
    /// CHECK: Escrow account
    #[account(
        mut,
        seeds = [b"escrow", market.key().as_ref()],
        bump
    )]
    pub escrow: UncheckedAccount<'info>,
    
    #[account(mut)]
    pub user: Signer<'info>,
    
    pub system_program: Program<'info, System>,
}

#[account]
pub struct Market {
    pub creator: Pubkey,
    pub question: String,
    pub description: String,
    pub expiry_timestamp: i64,
    pub yes_liquidity: u64,
    pub no_liquidity: u64,
    pub is_settled: bool,
    pub outcome: Option<bool>,
    pub bump: u8,
}

impl Market {
    pub const LEN: usize = 32 + // creator
        4 + 200 + // question (String)
        4 + 500 + // description (String)
        8 + // expiry_timestamp
        8 + // yes_liquidity
        8 + // no_liquidity
        1 + // is_settled
        1 + 1 + // outcome (Option<bool>)
        1; // bump
}

#[account]
pub struct BetAccount {
    pub user: Pubkey,
    pub market: Pubkey,
    pub outcome: bool,
    pub amount: u64,
    pub is_withdrawn: bool,
    pub bump: u8,
}

impl BetAccount {
    pub const LEN: usize = 32 + // user
        32 + // market
        1 + // outcome
        8 + // amount
        1 + // is_withdrawn
        1; // bump
}

#[error_code]
pub enum ErrorCode {
    #[msg("Invalid expiry time - must be in the future")]
    InvalidExpiryTime,
    #[msg("Invalid question length - must be between 1 and 200 characters")]
    InvalidQuestionLength,
    #[msg("Market has expired")]
    MarketExpired,
    #[msg("Market has not expired yet")]
    MarketNotExpired,
    #[msg("Market is already settled")]
    MarketAlreadySettled,
    #[msg("Market is not settled")]
    MarketNotSettled,
    #[msg("Invalid bet amount")]
    InvalidBetAmount,
    #[msg("Bet amount too small - minimum 0.01 SOL")]
    BetTooSmall,
    #[msg("Bet already withdrawn")]
    AlreadyWithdrawn,
    #[msg("No bet to withdraw")]
    NoBetToWithdraw,
    #[msg("No bet to claim")]
    NoBetToClaim,
    #[msg("Insufficient liquidity")]
    InsufficientLiquidity,
    #[msg("Unauthorized settlement - only creator can settle")]
    UnauthorizedSettlement,
    #[msg("Unauthorized withdrawal")]
    UnauthorizedWithdrawal,
    #[msg("Outcome not set")]
    OutcomeNotSet,
    #[msg("Not winning outcome")]
    NotWinningOutcome,
    #[msg("Arithmetic overflow")]
    Overflow,
}

